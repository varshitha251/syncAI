const express = require('express');
const Emergency = require('../models/Emergency');
const ReliefOrder = require('../models/ReliefOrder');
const AppSettings = require('../models/AppSettings');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { computePriorityScore } = require('../utils/geo');
const { emitNotification, logActivity, getSocketIO } = require('../utils/notifier');
const { calculateRoutes } = require('../services/routingService');
const { getWeatherForLocation } = require('../services/weatherService');

const router = express.Router();

// Get all emergencies (search, filter, sort)
router.get('/', authenticate, async (req, res) => {
  try {
    const { search, type, severity, status, sortBy = 'priorityScore', order = 'desc' } = req.query;
    const filter = {};
    if (type && type !== 'All') filter.type = type;
    if (severity && severity !== 'All') filter.severity = severity;
    if (status && status !== 'All') filter.status = status;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { location: { $regex: search, $options: 'i' } },
        { district: { $regex: search, $options: 'i' } },
        { emergencyId: { $regex: search, $options: 'i' } },
      ];
    }

    const sortObj = { [sortBy]: order === 'asc' ? 1 : -1 };
    const emergencies = await Emergency.find(filter).sort(sortObj);
    res.json({ emergencies });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get single emergency
router.get('/:id', authenticate, async (req, res) => {
  try {
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) return res.status(404).json({ message: 'Emergency not found.' });
    res.json({ emergency });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create emergency (Admin only)
router.post('/', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const count = await Emergency.countDocuments();
    const emergencyId = `EMG-2026-${String(count + 1).padStart(3, '0')}`;
    const settings = await AppSettings.findOne({ key: 'global' });

    const weather = await getWeatherForLocation(
      Number(req.body.latitude),
      Number(req.body.longitude),
      req.body.location
    );

    const priority = computePriorityScore(req.body, {
      weights: settings?.priorityWeights,
      weatherRiskScore: weather.riskScore,
    });

    const emergency = await Emergency.create({
      ...req.body,
      emergencyId,
      ...priority,
      createdBy: req.user._id,
    });

    await emitNotification({
      recipientRole: 'all',
      type: 'New emergency',
      title: `New ${emergency.severity} ${emergency.type}: ${emergency.location}`,
      message: `${emergency.emergencyId} — ${emergency.title} (${emergency.affectedPopulation.toLocaleString()} affected).`,
      severity: emergency.severity === 'Critical' ? 'critical' : 'warning',
      relatedEntityType: 'Emergency',
      relatedEntityId: emergency.emergencyId,
    });

    await logActivity({
      actor: req.user,
      action: 'Emergency Created',
      entityType: 'Emergency',
      entityId: emergency.emergencyId,
      details: `${emergency.title} (${emergency.severity})`,
    });

    const io = getSocketIO();
    if (io) io.emit('emergency:updated', emergency);

    res.status(201).json({ emergency });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update emergency or override priority (Admin only)
router.put('/:id', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) return res.status(404).json({ message: 'Emergency not found.' });

    const { priorityOverrideScore, priorityOverrideReason, ...rest } = req.body;
    Object.assign(emergency, rest);

    if (priorityOverrideScore !== undefined && priorityOverrideScore !== null) {
      emergency.priorityScore = Math.min(100, Math.max(0, Number(priorityOverrideScore)));
      emergency.priorityOverride = {
        overridden: true,
        score: emergency.priorityScore,
        reason: priorityOverrideReason || 'Manual coordinator assessment override',
        overriddenBy: req.user.name,
        overriddenAt: new Date(),
      };
    } else if (!emergency.priorityOverride?.overridden) {
      const settings = await AppSettings.findOne({ key: 'global' });
      const p = computePriorityScore(emergency, { weights: settings?.priorityWeights });
      emergency.priorityScore = p.priorityScore;
      emergency.priorityFactors = p.priorityFactors;
    }

    await emergency.save();
    await logActivity({
      actor: req.user,
      action: 'Emergency Updated',
      entityType: 'Emergency',
      entityId: emergency.emergencyId,
      details: `Status: ${emergency.status}, Priority: ${emergency.priorityScore}`,
    });

    const io = getSocketIO();
    if (io) io.emit('emergency:updated', emergency);

    res.json({ emergency });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Add hazard zone polygon (Admin only)
router.post('/:id/hazard-zone', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) return res.status(404).json({ message: 'Emergency not found.' });

    const { name, severity = 'High', coordinates, notes = '' } = req.body;
    if (!name || !Array.isArray(coordinates) || coordinates.length < 3) {
      return res.status(400).json({ message: 'Hazard zone name and at least 3 [lat, lng] coordinates are required.' });
    }

    emergency.hazardZones.push({ name, severity, coordinates, notes });
    await emergency.save();

    const io = getSocketIO();
    if (io) io.emit('emergency:updated', emergency);

    res.json({ emergency, message: 'Hazard zone added.' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Report roadblock & automatically trigger Route Optimisation Agent replanning
router.post('/:id/roadblock', authenticate, authorizeRoles('admin', 'driver'), async (req, res) => {
  try {
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) return res.status(404).json({ message: 'Emergency not found.' });

    const { roadName, reason, latitude, longitude } = req.body;
    if (!roadName || !reason || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ message: 'Road name, reason, latitude, and longitude are required.' });
    }

    emergency.blockedRoads.push({
      roadName,
      reason,
      latitude: Number(latitude),
      longitude: Number(longitude),
      reportedBy: `${req.user.name} (${req.user.role})`,
      active: true,
    });

    const settings = await AppSettings.findOne({ key: 'global' });
    if (!emergency.priorityOverride?.overridden) {
      const p = computePriorityScore(emergency, { weights: settings?.priorityWeights });
      emergency.priorityScore = p.priorityScore;
      emergency.priorityFactors = p.priorityFactors;
    }
    await emergency.save();

    await emitNotification({
      recipientRole: 'admin',
      type: 'Reported roadblock',
      title: `Roadblock Reported near ${emergency.location}`,
      message: `${roadName}: ${reason}. Triggering Route Optimisation replanning.`,
      severity: 'critical',
      relatedEntityType: 'Emergency',
      relatedEntityId: emergency.emergencyId,
    });

    // Replan affected active orders for this emergency
    const activeOrders = await ReliefOrder.find({
      emergencyId: emergency._id,
      status: { $in: ['AI Proposed', 'Pending Approval', 'Approved', 'Supplier Accepted', 'Ready for Pickup', 'Driver Assigned', 'Picked Up', 'In Transit'] },
    }).populate('vehicleId');

    const replannedOrders = [];
    for (const order of activeOrders) {
      const routeResult = await calculateRoutes({
        origin: { lat: order.pickupLocation.latitude, lng: order.pickupLocation.longitude },
        destination: { lat: order.deliveryDestination.latitude, lng: order.deliveryDestination.longitude },
        hazardZones: emergency.hazardZones,
        blockedRoads: emergency.blockedRoads,
        vehicleType: order.vehicleId?.vehicleType || 'Van',
        routeWeights: settings?.routeWeights,
      });

      if (routeResult.recommendedRoute) {
        order.recommendedRoute = routeResult.recommendedRoute;
        order.alternativeRoutes = routeResult.alternativeRoutes;
        order.estimatedTravelTimeMin = routeResult.recommendedRoute.estimatedTimeMin;
        order.statusHistory.push({
          status: order.status,
          changedBy: 'Route Optimisation Agent',
          role: 'system',
          note: `Route recalculated after roadblock on ${roadName}: ${routeResult.recommendedRoute.routeName}`,
        });
        await order.save();
        replannedOrders.push(order);

        if (order.driverId) {
          await emitNotification({
            recipientId: order.driverId,
            recipientRole: 'driver',
            type: 'Route change',
            title: `Route Updated for ${order.orderId}`,
            message: `Roadblock reported on ${roadName}. Revised route: ${routeResult.recommendedRoute.routeName} (${routeResult.recommendedRoute.distanceKm} km).`,
            severity: 'warning',
            relatedEntityType: 'ReliefOrder',
            relatedEntityId: order.orderId,
          });
        }
      } else {
        await emitNotification({
          recipientRole: 'admin',
          type: 'Route change',
          title: `Manual Assessment Needed: ${order.orderId}`,
          message: `Roadblock on ${roadName} eliminated valid routes. Manual coordinator assessment required.`,
          severity: 'critical',
          relatedEntityType: 'ReliefOrder',
          relatedEntityId: order.orderId,
        });
      }
    }

    await logActivity({
      actor: req.user,
      action: 'Roadblock Reported & Routes Replanned',
      entityType: 'Emergency',
      entityId: emergency.emergencyId,
      details: `${roadName} (${reason}) — ${replannedOrders.length} active order(s) recalculated.`,
    });

    const io = getSocketIO();
    if (io) {
      io.emit('emergency:updated', emergency);
      io.emit('route:replanned', { emergencyId: emergency._id, orders: replannedOrders });
    }

    res.json({
      emergency,
      replannedCount: replannedOrders.length,
      replannedOrders,
      message: `Roadblock recorded and ${replannedOrders.length} active route(s) recalculated.`,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Delete emergency (Admin only)
router.delete('/:id', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const emergency = await Emergency.findByIdAndDelete(req.params.id);
    if (!emergency) return res.status(404).json({ message: 'Emergency not found.' });
    res.json({ message: 'Emergency removed.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
