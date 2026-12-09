const express = require('express');
const Vehicle = require('../models/Vehicle');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { emitNotification, logActivity, getSocketIO } = require('../utils/notifier');

const router = express.Router();

// Get vehicles
router.get('/', authenticate, async (req, res) => {
  try {
    const filter = req.user.role === 'driver' && req.query.all !== 'true' ? { driverId: req.user._id } : {};
    if (req.query.status && req.query.status !== 'All') filter.status = req.query.status;
    if (req.query.availability === 'true') filter.availability = true;

    const vehicles = await Vehicle.find(filter)
      .populate('driverId', 'name email phone organizationName')
      .populate('assignedDeliveryId', 'orderId status deliveryDestination')
      .sort({ createdAt: -1 });
    res.json({ vehicles });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Register vehicle (Driver or Admin)
router.post('/', authenticate, authorizeRoles('driver', 'admin'), async (req, res) => {
  try {
    const count = await Vehicle.countDocuments();
    const vehicleId = `VEH-2026-${String(count + 1).padStart(3, '0')}`;
    const driverId = req.user.role === 'admin' && req.body.driverId ? req.body.driverId : req.user._id;

    const vehicle = await Vehicle.create({
      vehicleId,
      driverId,
      vehicleNumber: req.body.vehicleNumber,
      vehicleType: req.body.vehicleType,
      maxCapacityKg: Number(req.body.maxCapacityKg),
      latitude: Number(req.body.latitude ?? 17.385),
      longitude: Number(req.body.longitude ?? 78.4867),
      isSimulatedLocation: req.body.isSimulatedLocation !== false,
      availability: req.body.availability !== false,
      status: req.body.status || 'Available',
    });

    await logActivity({
      actor: req.user,
      action: 'Vehicle Registered',
      entityType: 'Vehicle',
      entityId: vehicle.vehicleId,
      details: `${vehicle.vehicleNumber} (${vehicle.vehicleType}, ${vehicle.maxCapacityKg} kg)`,
    });

    res.status(201).json({ vehicle });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update vehicle details / status / breakdown
router.put('/:id', authenticate, authorizeRoles('driver', 'admin'), async (req, res) => {
  try {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found.' });

    if (req.user.role === 'driver' && vehicle.driverId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only update your own vehicle.' });
    }

    const fields = ['vehicleNumber', 'vehicleType', 'maxCapacityKg', 'availability', 'status', 'breakdownNote'];
    for (const f of fields) {
      if (req.body[f] !== undefined) vehicle[f] = req.body[f];
    }

    if (vehicle.status === 'Under Maintenance' || vehicle.status === 'Unavailable') {
      vehicle.availability = false;
      if (req.body.breakdownNote) {
        await emitNotification({
          recipientRole: 'admin',
          type: 'Delivery delay',
          title: `Vehicle Issue Reported: ${vehicle.vehicleNumber}`,
          message: `Driver reported ${vehicle.status}: ${req.body.breakdownNote}`,
          severity: 'critical',
          relatedEntityType: 'Vehicle',
          relatedEntityId: vehicle.vehicleId,
        });
      }
    } else if (vehicle.status === 'Available') {
      vehicle.availability = true;
      vehicle.breakdownNote = '';
    }

    await vehicle.save();
    const io = getSocketIO();
    if (io) io.emit('vehicle:updated', vehicle);

    res.json({ vehicle });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update live or simulated GPS location
router.put('/:id/location', authenticate, authorizeRoles('driver', 'admin'), async (req, res) => {
  try {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found.' });
    if (req.user.role === 'driver' && vehicle.driverId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const { latitude, longitude, isSimulatedLocation = false } = req.body;
    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({ message: 'Latitude and longitude are required.' });
    }

    vehicle.latitude = Number(latitude);
    vehicle.longitude = Number(longitude);
    vehicle.isSimulatedLocation = Boolean(isSimulatedLocation);
    vehicle.lastLocationUpdate = new Date();
    await vehicle.save();

    const io = getSocketIO();
    if (io) {
      io.to('role:admin').emit('vehicle:location', {
        vehicleId: vehicle._id,
        code: vehicle.vehicleId,
        vehicleNumber: vehicle.vehicleNumber,
        latitude: vehicle.latitude,
        longitude: vehicle.longitude,
        isSimulatedLocation: vehicle.isSimulatedLocation,
        status: vehicle.status,
        assignedDeliveryId: vehicle.assignedDeliveryId,
        lastLocationUpdate: vehicle.lastLocationUpdate,
      });
    }

    res.json({ vehicle });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
