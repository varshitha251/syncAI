const express = require('express');
const Emergency = require('../models/Emergency');
const Inventory = require('../models/Inventory');
const Vehicle = require('../models/Vehicle');
const ReliefOrder = require('../models/ReliefOrder');
const User = require('../models/User');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const AgentWorkflow = require('../models/AgentWorkflow');
const AppSettings = require('../models/AppSettings');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { getWeatherForLocation } = require('../services/weatherService');
const { calculateRoutes } = require('../services/routingService');
const { computePriorityScore } = require('../utils/geo');
const { emitNotification, logActivity, getSocketIO } = require('../utils/notifier');
const { seedDatabase } = require('../seed/seed');

const router = express.Router();

// Admin Dashboard Overview (calculated from actual MongoDB records)
router.get('/overview', authenticate, async (req, res) => {
  try {
    const [
      emergencies,
      registeredSuppliers,
      vehicles,
      orders,
      inventory,
      latestWorkflow,
      recentAlerts,
      recentActivity,
    ] = await Promise.all([
      Emergency.find({}),
      User.countDocuments({ role: 'supplier' }),
      Vehicle.find({}),
      ReliefOrder.find({}),
      Inventory.find({}),
      AgentWorkflow.findOne({}).sort({ createdAt: -1 }),
      Notification.find({}).sort({ createdAt: -1 }).limit(8),
      ActivityLog.find({}).sort({ createdAt: -1 }).limit(12),
    ]);

    const activeEmergencies = emergencies.filter((e) => e.status !== 'Resolved');
    const criticalEmergencies = activeEmergencies.filter((e) => e.severity === 'Critical');
    const availableVehicles = vehicles.filter((v) => v.availability && v.status === 'Available');
    const pendingOrders = orders.filter((o) =>
      ['AI Proposed', 'Pending Approval', 'Approved', 'Supplier Accepted', 'Ready for Pickup', 'Driver Assigned', 'Picked Up', 'In Transit'].includes(o.status)
    );
    const completedDeliveries = orders.filter((o) => o.status === 'Delivered');
    const totalAvailableSupplies = inventory.reduce((sum, item) => sum + item.availableQuantity, 0);
    const affectedPopulation = activeEmergencies.reduce((sum, e) => sum + (e.affectedPopulation || 0), 0);

    // Supply distribution chart data by category
    const categoryMap = {};
    for (const item of inventory) {
      if (!categoryMap[item.category]) {
        categoryMap[item.category] = { category: item.category, available: 0, reserved: 0 };
      }
      categoryMap[item.category].available += item.availableQuantity;
      categoryMap[item.category].reserved += item.reservedQuantity;
    }

    const orderStatusMap = {};
    for (const o of orders) {
      orderStatusMap[o.status] = (orderStatusMap[o.status] || 0) + 1;
    }

    res.json({
      stats: {
        totalActiveEmergencies: activeEmergencies.length,
        criticalEmergencies: criticalEmergencies.length,
        registeredSuppliers,
        availableVehicles: availableVehicles.length,
        totalVehicles: vehicles.length,
        pendingOrders: pendingOrders.length,
        completedDeliveries: completedDeliveries.length,
        totalAvailableSupplies,
        affectedPopulation,
        aiWorkflowStatus: latestWorkflow ? latestWorkflow.status : 'Idle',
      },
      supplyDistribution: Object.values(categoryMap),
      orderStatusBreakdown: Object.entries(orderStatusMap).map(([status, count]) => ({ status, count })),
      latestWorkflow,
      recentAlerts,
      recentActivity,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Weather Monitoring endpoint
router.get('/weather', authenticate, async (req, res) => {
  try {
    const lat = Number(req.query.lat ?? 17.385);
    const lng = Number(req.query.lng ?? 78.4867);
    const name = req.query.name || 'Monitored Zone';
    const data = await getWeatherForLocation(lat, lng, name);

    // Generate rule-based weather warning notification if requested on check
    if (req.query.notify === 'true' && (data.riskLevel === 'Critical' || data.riskLevel === 'High')) {
      await emitNotification({
        recipientRole: 'admin',
        type: 'Critical weather warning',
        title: `${data.riskLevel} Weather Risk: ${data.locationName}`,
        message: `${data.current.condition} (Rain: ${data.current.rainfallMm1h} mm/h, Wind: ${data.current.windSpeedMs} m/s). Advisory only; verify road conditions.`,
        severity: data.riskLevel === 'Critical' ? 'critical' : 'warning',
        relatedEntityType: 'Weather',
        relatedEntityId: data.locationName,
      });
    }

    res.json({ weather: data });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Route Optimisation & Dijkstra Simulation endpoint
router.post('/routes/optimize', authenticate, async (req, res) => {
  try {
    const {
      originLat,
      originLng,
      destLat,
      destLng,
      emergencyId,
      vehicleType = 'Van',
      useSimulationGraph = false,
      weatherRiskScore = 35,
    } = req.body;

    let hazardZones = req.body.hazardZones || [];
    let blockedRoads = req.body.blockedRoads || [];

    if (emergencyId) {
      const emg = await Emergency.findById(emergencyId);
      if (emg) {
        hazardZones = emg.hazardZones || [];
        blockedRoads = emg.blockedRoads || [];
      }
    }

    const settings = await AppSettings.findOne({ key: 'global' });
    const result = await calculateRoutes({
      origin: { lat: Number(originLat), lng: Number(originLng) },
      destination: { lat: Number(destLat), lng: Number(destLng) },
      hazardZones,
      blockedRoads,
      vehicleType,
      weatherRiskScore: Number(weatherRiskScore),
      routeWeights: settings?.routeWeights,
      useSimulationGraph: Boolean(useSimulationGraph),
    });

    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Notifications
router.get('/notifications', authenticate, async (req, res) => {
  try {
    const filter = {
      $or: [
        { recipientId: req.user._id },
        { recipientId: null, recipientRole: { $in: ['all', req.user.role] } },
      ],
    };
    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(50);
    const unreadCount = notifications.filter(
      (n) => !n.readBy.some((id) => id.toString() === req.user._id.toString())
    ).length;

    res.json({
      notifications: notifications.map((n) => ({
        ...n.toObject(),
        isRead: n.readBy.some((id) => id.toString() === req.user._id.toString()),
      })),
      unreadCount,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/notifications/:id/read', authenticate, async (req, res) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, { $addToSet: { readBy: req.user._id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/notifications/read-all', authenticate, async (req, res) => {
  try {
    const filter = {
      $or: [
        { recipientId: req.user._id },
        { recipientId: null, recipientRole: { $in: ['all', req.user.role] } },
      ],
    };
    await Notification.updateMany(filter, { $addToSet: { readBy: req.user._id } });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Settings
router.get('/settings', authenticate, async (req, res) => {
  try {
    let settings = await AppSettings.findOne({ key: 'global' });
    if (!settings) settings = await AppSettings.create({ key: 'global' });
    res.json({
      settings,
      apiStatus: {
        openWeatherConfigured: Boolean(process.env.OPENWEATHER_API_KEY),
        openRouteServiceConfigured: Boolean(process.env.OPENROUTESERVICE_API_KEY),
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/settings', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const settings = await AppSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: req.body },
      { new: true, upsert: true }
    );
    await logActivity({
      actor: req.user,
      action: 'Settings Updated',
      entityType: 'AppSettings',
      entityId: 'global',
      details: 'Updated scoring weights / weather refresh interval.',
    });
    res.json({ settings });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Simulation Mode: Load Predefined Academic Scenarios
router.post('/simulation/load', authenticate, authorizeRoles('admin'), async (req, res) => {
  try {
    const { scenario } = req.body; // 'hyderabad-flood' | 'coastal-cyclone' | 'reset-all'
    if (scenario === 'reset-all') {
      await seedDatabase({ force: true });
      const io = getSocketIO();
      if (io) io.emit('simulation:updated', { scenario });
      return res.json({ message: 'Full academic baseline dataset restored.' });
    }

    const scenarios = {
      'hyderabad-flood': {
        title: '[SIMULATION] Severe Musi Basin Urban Flood — Begum Bazar & Amberpet',
        type: 'Flood',
        description:
          'Simulated extreme monsoon rainfall (38 mm/h) overflowing Hussain Sagar surplus nala and Musi corridor. Multiple arterial bridges closed.',
        location: 'Amberpet & Begum Bazar',
        district: 'Hyderabad',
        state: 'Telangana',
        latitude: 17.3885,
        longitude: 78.5142,
        affectedPopulation: 24000,
        severity: 'Critical',
        requiredSupplies: [
          { category: 'Drinking water', itemName: 'Purified Water Cans', quantity: 1200, unit: 'cans' },
          { category: 'Food packets', itemName: 'Meal Packets', quantity: 2000, unit: 'packets' },
          { category: 'Medicines', itemName: 'ORS & Fever Medicines', quantity: 400, unit: 'boxes' },
        ],
        hazardZones: [
          {
            name: 'Amberpet Flooded Lowland Polygon',
            severity: 'Critical',
            coordinates: [
              [17.396, 78.502],
              [17.399, 78.522],
              [17.381, 78.524],
              [17.379, 78.501],
            ],
            notes: 'Simulated 1.5m inundation zone',
          },
        ],
        blockedRoads: [
          {
            roadName: 'Amberpet - Golnaka Causeway',
            reason: 'Simulated floodwater overflow',
            latitude: 17.391,
            longitude: 78.511,
            reportedBy: 'Simulation Engine',
            active: true,
          },
        ],
        isSimulated: true,
        simulationScenario: 'hyderabad-flood',
      },
      'coastal-cyclone': {
        title: '[SIMULATION] Category-3 Cyclone Landfall — Kakinada & Coastal AP',
        type: 'Cyclone',
        description:
          'Simulated cyclonic storm with 115 km/h winds and storm surge along coastal Andhra Pradesh. Evacuation shelters require tents, water, and rice packs.',
        location: 'Kakinada Port Sector',
        district: 'Kakinada',
        state: 'Andhra Pradesh',
        latitude: 16.9891,
        longitude: 82.2475,
        affectedPopulation: 31000,
        severity: 'Critical',
        requiredSupplies: [
          { category: 'Tents', itemName: 'Waterproof Relief Tents', quantity: 250, unit: 'tents' },
          { category: 'Rice and grains', itemName: 'Rice & Dal Packs', quantity: 900, unit: 'bags' },
          { category: 'Drinking water', itemName: 'Water Jerrycans', quantity: 1400, unit: 'cans' },
        ],
        hazardZones: [
          {
            name: 'Kakinada Storm Surge Zone',
            severity: 'Critical',
            coordinates: [
              [16.975, 82.238],
              [17.005, 82.256],
              [16.994, 82.272],
              [16.968, 82.252],
            ],
            notes: 'Simulated coastal surge exclusion zone',
          },
        ],
        blockedRoads: [
          {
            roadName: 'Beach Road Coastal Highway',
            reason: 'Downed power lines and tidal surge',
            latitude: 16.988,
            longitude: 82.254,
            reportedBy: 'Simulation Engine',
            active: true,
          },
        ],
        isSimulated: true,
        simulationScenario: 'coastal-cyclone',
      },
    };

    const chosen = scenarios[scenario];
    if (!chosen) {
      return res.status(400).json({ message: 'Unknown simulation scenario.' });
    }

    const count = await Emergency.countDocuments();
    const emergencyId = `SIM-2026-${String(count + 1).padStart(3, '0')}`;
    const p = computePriorityScore(chosen, { shortagePct: 45, weatherRiskScore: 88 });

    const emergency = await Emergency.create({
      ...chosen,
      emergencyId,
      ...p,
      status: 'Reported',
      createdBy: req.user._id,
    });

    await emitNotification({
      recipientRole: 'admin',
      type: 'New emergency',
      title: `Simulation Loaded: ${emergency.emergencyId}`,
      message: `${emergency.title} ready for AI Agent Control Center execution.`,
      severity: 'warning',
      relatedEntityType: 'Emergency',
      relatedEntityId: emergency.emergencyId,
    });

    await logActivity({
      actor: req.user,
      action: 'Simulation Scenario Loaded',
      entityType: 'Emergency',
      entityId: emergency.emergencyId,
      details: `Loaded ${scenario} simulation.`,
    });

    const io = getSocketIO();
    if (io) io.emit('emergency:updated', emergency);

    res.status(201).json({ emergency });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
