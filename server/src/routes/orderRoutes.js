const express = require('express');
const ReliefOrder = require('../models/ReliefOrder');
const Inventory = require('../models/Inventory');
const Vehicle = require('../models/Vehicle');
const Emergency = require('../models/Emergency');
const AppSettings = require('../models/AppSettings');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { emitNotification, logActivity, getSocketIO } = require('../utils/notifier');
const { calculateRoutes } = require('../services/routingService');

const router = express.Router();

async function reserveInventoryAtomically(order) {
  if (order.inventoryReserved) return { ok: true };
  const reservedRecords = [];

  try {
    for (const item of order.supplyItems) {
      if (!item.inventoryId || item.allocatedQty <= 0) continue;
      const updated = await Inventory.findOneAndUpdate(
        { _id: item.inventoryId, availableQuantity: { $gte: item.allocatedQty } },
        {
          $inc: {
            availableQuantity: -item.allocatedQty,
            reservedQuantity: item.allocatedQty,
          },
          $set: { lastUpdated: new Date() },
        },
        { new: true }
      );
      if (!updated) {
        throw new Error(`Insufficient stock for ${item.productName} (requested ${item.allocatedQty} ${item.unit}).`);
      }
      // Trigger save hook logic for availabilityStatus
      await updated.save();
      reservedRecords.push({ inventoryId: item.inventoryId, qty: item.allocatedQty });
    }
    return { ok: true };
  } catch (err) {
    // Rollback any partial reservations
    for (const rec of reservedRecords) {
      const rolled = await Inventory.findByIdAndUpdate(
        rec.inventoryId,
        { $inc: { availableQuantity: rec.qty, reservedQuantity: -rec.qty } },
        { new: true }
      );
      if (rolled) await rolled.save();
    }
    return { ok: false, error: err.message };
  }
}

async function releaseReservedInventory(order) {
  if (!order.inventoryReserved) return;
  for (const item of order.supplyItems) {
    if (!item.inventoryId || item.allocatedQty <= 0) continue;
    const inv = await Inventory.findById(item.inventoryId);
    if (inv) {
      const releaseQty = Math.min(inv.reservedQuantity, item.allocatedQty);
      inv.availableQuantity += releaseQty;
      inv.reservedQuantity -= releaseQty;
      await inv.save();
    }
  }
  order.inventoryReserved = false;
}

async function consumeReservedInventory(order) {
  if (!order.inventoryReserved) return;
  for (const item of order.supplyItems) {
    if (!item.inventoryId || item.allocatedQty <= 0) continue;
    const inv = await Inventory.findById(item.inventoryId);
    if (inv) {
      inv.reservedQuantity = Math.max(0, inv.reservedQuantity - item.allocatedQty);
      await inv.save();
    }
  }
  order.inventoryReserved = false;
}

// Get orders scoped by role
router.get('/', authenticate, async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === 'supplier') filter.supplierId = req.user._id;
    if (req.user.role === 'driver') filter.driverId = req.user._id;
    if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;

    const orders = await ReliefOrder.find(filter)
      .populate('emergencyId', 'emergencyId title type severity location district state latitude longitude')
      .populate('supplierId', 'name email organizationName warehouseName warehouseAddress phone')
      .populate('driverId', 'name email phone')
      .populate('vehicleId', 'vehicleId vehicleNumber vehicleType maxCapacityKg latitude longitude isSimulatedLocation status')
      .sort({ createdAt: -1 });

    res.json({ orders });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin approves an AI-proposed / Pending Approval order -> atomic stock reservation
router.post('/:id/approve', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const order = await ReliefOrder.findById(req.params.id).populate('emergencyId');
    if (!order) return res.status(404).json({ message: 'Relief order not found.' });

    if (!['AI Proposed', 'Pending Approval'].includes(order.status)) {
      return res.status(400).json({ message: `Order is already in "${order.status}" state.` });
    }

    const reservation = await reserveInventoryAtomically(order);
    if (!reservation.ok) {
      return res.status(409).json({ message: reservation.error });
    }

    order.inventoryReserved = true;
    order.status = 'Approved';
    order.approvalDetails = {
      approvedBy: req.user._id,
      approvedByName: req.user.name,
      approvedAt: new Date(),
      notes: req.body.notes || 'Approved by Emergency Coordinator',
    };
    order.statusHistory.push({
      status: 'Approved',
      changedBy: req.user.name,
      role: 'admin',
      note: req.body.notes || 'Coordinator approved and reserved warehouse stock',
    });

    if (order.vehicleId) {
      await Vehicle.findByIdAndUpdate(order.vehicleId, {
        status: 'Assigned',
        availability: false,
        assignedDeliveryId: order._id,
      });
    }

    if (order.emergencyId && order.emergencyId.status === 'Reported') {
      await Emergency.findByIdAndUpdate(order.emergencyId._id, { status: 'Relief In Progress' });
    }

    await order.save();

    await emitNotification({
      recipientId: order.supplierId,
      recipientRole: 'supplier',
      type: 'New relief order',
      title: `Approved Relief Order: ${order.orderId}`,
      message: `Please confirm and pack ${order.totalAllocatedQty} allocated units for ${order.deliveryDestination?.address}.`,
      severity: 'info',
      relatedEntityType: 'ReliefOrder',
      relatedEntityId: order.orderId,
    });

    if (order.driverId) {
      await emitNotification({
        recipientId: order.driverId,
        recipientRole: 'driver',
        type: 'Driver assignment',
        title: `Assigned Delivery: ${order.orderId}`,
        message: `Pickup at ${order.pickupLocation?.address} -> ${order.deliveryDestination?.address}.`,
        severity: 'info',
        relatedEntityType: 'ReliefOrder',
        relatedEntityId: order.orderId,
      });
    }

    await logActivity({
      actor: req.user,
      action: 'Relief Order Approved',
      entityType: 'ReliefOrder',
      entityId: order.orderId,
      details: `Reserved ${order.totalAllocatedQty} units and notified supplier/driver.`,
    });

    const io = getSocketIO();
    if (io) io.emit('order:updated', order);

    res.json({ order, message: 'Order approved and inventory reserved atomically.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update order status (Supplier / Driver / Admin)
router.post('/:id/status', authenticate, async (req, res) => {
  try {
    const { status, note = '', driverId, vehicleId, deliveryProofNote } = req.body;
    const order = await ReliefOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    // Role checks
    if (req.user.role === 'supplier') {
      if (order.supplierId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Not authorized for this order.' });
      }
      if (!['Supplier Accepted', 'Ready for Pickup', 'Rejected'].includes(status)) {
        return res.status(403).json({ message: 'Supplier can only mark Accepted, Ready for Pickup, or Rejected.' });
      }
    } else if (req.user.role === 'driver') {
      if (!order.driverId || order.driverId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Not assigned to this delivery.' });
      }
      if (!['Picked Up', 'In Transit', 'Delivered'].includes(status)) {
        return res.status(403).json({ message: 'Driver can only mark Picked Up, In Transit, or Delivered.' });
      }
    }

    if (driverId && req.user.role === 'admin') order.driverId = driverId;
    if (vehicleId && req.user.role === 'admin') {
      order.vehicleId = vehicleId;
      await Vehicle.findByIdAndUpdate(vehicleId, {
        status: 'Assigned',
        availability: false,
        assignedDeliveryId: order._id,
      });
    }

    if (status === 'Rejected' || status === 'Cancelled') {
      await releaseReservedInventory(order);
      if (order.vehicleId) {
        await Vehicle.findByIdAndUpdate(order.vehicleId, {
          status: 'Available',
          availability: true,
          assignedDeliveryId: null,
          currentLoadKg: 0,
        });
      }
    }

    if (status === 'In Transit' && order.vehicleId) {
      await Vehicle.findByIdAndUpdate(order.vehicleId, { status: 'In Transit', availability: false });
    }

    if (status === 'Delivered') {
      await consumeReservedInventory(order);
      order.deliveredAt = new Date();
      if (deliveryProofNote) order.deliveryProofNote = deliveryProofNote;
      if (order.vehicleId) {
        await Vehicle.findByIdAndUpdate(order.vehicleId, {
          status: 'Available',
          availability: true,
          assignedDeliveryId: null,
          currentLoadKg: 0,
        });
      }
    }

    order.status = status;
    order.statusHistory.push({
      status,
      changedBy: req.user.name,
      role: req.user.role,
      note: note || `Status updated to ${status}`,
    });
    await order.save();

    // Notifications
    if (status === 'Supplier Accepted' || status === 'Ready for Pickup') {
      await emitNotification({
        recipientRole: 'admin',
        type: 'Supplier acceptance',
        title: `${order.orderId}: ${status}`,
        message: `${req.user.name} updated order ${order.orderId} to ${status}.`,
        severity: 'success',
        relatedEntityType: 'ReliefOrder',
        relatedEntityId: order.orderId,
      });
      if (order.driverId && status === 'Ready for Pickup') {
        await emitNotification({
          recipientId: order.driverId,
          recipientRole: 'driver',
          type: 'Driver assignment',
          title: `Cargo Ready for Pickup: ${order.orderId}`,
          message: `Supplies are packed at ${order.pickupLocation?.address}.`,
          severity: 'info',
          relatedEntityType: 'ReliefOrder',
          relatedEntityId: order.orderId,
        });
      }
    } else if (status === 'Delivered') {
      await emitNotification({
        recipientRole: 'admin',
        type: 'Delivery completion',
        title: `Delivery Completed: ${order.orderId}`,
        message: `${req.user.name} confirmed delivery at ${order.deliveryDestination?.address}.`,
        severity: 'success',
        relatedEntityType: 'ReliefOrder',
        relatedEntityId: order.orderId,
      });
    } else if (status === 'Rejected') {
      await emitNotification({
        recipientRole: 'admin',
        type: 'New relief order',
        title: `Order Rejected by Supplier: ${order.orderId}`,
        message: `Reserved stock released. Re-run AI allocation or select another supplier. Reason: ${note || 'N/A'}`,
        severity: 'warning',
        relatedEntityType: 'ReliefOrder',
        relatedEntityId: order.orderId,
      });
    }

    await logActivity({
      actor: req.user,
      action: `Order ${status}`,
      entityType: 'ReliefOrder',
      entityId: order.orderId,
      details: note || `Updated to ${status}`,
    });

    const io = getSocketIO();
    if (io) io.emit('order:updated', order);

    res.json({ order });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Request alternative route for an order (Driver or Admin)
router.post('/:id/recalculate-route', authenticate, authorizeRoles('driver', 'admin'), async (req, res) => {
  try {
    const order = await ReliefOrder.findById(req.params.id).populate('emergencyId').populate('vehicleId');
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    const settings = await AppSettings.findOne({ key: 'global' });
    const emergency = order.emergencyId;

    const result = await calculateRoutes({
      origin: { lat: order.pickupLocation.latitude, lng: order.pickupLocation.longitude },
      destination: { lat: order.deliveryDestination.latitude, lng: order.deliveryDestination.longitude },
      hazardZones: emergency?.hazardZones || [],
      blockedRoads: emergency?.blockedRoads || [],
      vehicleType: order.vehicleId?.vehicleType || 'Van',
      routeWeights: settings?.routeWeights,
    });

    if (!result.recommendedRoute) {
      await emitNotification({
        recipientRole: 'admin',
        type: 'Route change',
        title: `Manual Route Assessment Required: ${order.orderId}`,
        message: result.message,
        severity: 'critical',
        relatedEntityType: 'ReliefOrder',
        relatedEntityId: order.orderId,
      });
      return res.status(422).json({ message: result.message, manualAssessmentRequired: true });
    }

    order.recommendedRoute = result.recommendedRoute;
    order.alternativeRoutes = result.alternativeRoutes;
    order.estimatedTravelTimeMin = result.recommendedRoute.estimatedTimeMin;
    order.statusHistory.push({
      status: order.status,
      changedBy: req.user.name,
      role: req.user.role,
      note: `Route recalculated: ${result.recommendedRoute.routeName}`,
    });
    await order.save();

    await emitNotification({
      recipientRole: 'admin',
      type: 'Route change',
      title: `Route Recalculated for ${order.orderId}`,
      message: result.recommendedRoute.explanation,
      severity: 'info',
      relatedEntityType: 'ReliefOrder',
      relatedEntityId: order.orderId,
    });

    const io = getSocketIO();
    if (io) io.emit('order:updated', order);

    res.json({ order, routeResult: result });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
