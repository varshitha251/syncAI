require('dotenv').config();
const User = require('../models/User');
const Emergency = require('../models/Emergency');
const Inventory = require('../models/Inventory');
const Vehicle = require('../models/Vehicle');
const ReliefOrder = require('../models/ReliefOrder');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const AppSettings = require('../models/AppSettings');
const { computePriorityScore } = require('../utils/geo');

async function seedDatabase({ force = false } = {}) {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !force) {
    return { seeded: false, message: 'Database already populated.' };
  }

  if (force) {
    await Promise.all([
      User.deleteMany({}),
      Emergency.deleteMany({}),
      Inventory.deleteMany({}),
      Vehicle.deleteMany({}),
      ReliefOrder.deleteMany({}),
      Notification.deleteMany({}),
      ActivityLog.deleteMany({}),
      AppSettings.deleteMany({}),
    ]);
  }

  // 1. Settings
  await AppSettings.create({ key: 'global' });

  // 2. Users (Admin created securely only via seed)
  const admin = await User.create({
    name: 'Dr. Ananya Rao (Emergency Coordinator)',
    email: process.env.ADMIN_EMAIL || 'admin@rescuesync.ai',
    password: process.env.ADMIN_PASSWORD || 'Admin@123',
    role: 'admin',
    phone: '+91-98480-11223',
    organizationName: 'State Emergency Operations Center (SEOC)',
  });

  const supplier1 = await User.create({
    name: 'Karthik Reddy',
    email: 'supplier1@rescuesync.ai',
    password: 'Password@123',
    role: 'supplier',
    phone: '+91-98490-33445',
    organizationName: 'Deccan Relief Logistics Hub',
    warehouseName: 'Nacharam Central Depot',
    warehouseAddress: 'IDA Nacharam, Hyderabad, Telangana',
    warehouseLat: 17.4312,
    warehouseLng: 78.5541,
  });

  const supplier2 = await User.create({
    name: 'Meera Nair',
    email: 'supplier2@rescuesync.ai',
    password: 'Password@123',
    role: 'supplier',
    phone: '+91-98485-77889',
    organizationName: 'Coastal Aid & Medical Depot',
    warehouseName: 'Gajuwaka Coastal Warehouse',
    warehouseAddress: 'Gajuwaka Industrial Estate, Visakhapatnam, AP',
    warehouseLat: 17.6868,
    warehouseLng: 83.2185,
  });

  const supplier3 = await User.create({
    name: 'Vikram Sharma',
    email: 'supplier3@rescuesync.ai',
    password: 'Password@123',
    role: 'supplier',
    phone: '+91-98492-55667',
    organizationName: 'Telangana MedSupply Network',
    warehouseName: 'Kukatpally Medical Hub',
    warehouseAddress: 'Kukatpally Phase 2, Hyderabad, Telangana',
    warehouseLat: 17.4849,
    warehouseLng: 78.4138,
  });

  const driver1 = await User.create({
    name: 'Ramesh Babu',
    email: 'driver1@rescuesync.ai',
    password: 'Password@123',
    role: 'driver',
    phone: '+91-99081-22334',
    organizationName: 'Rapid Relief Fleet',
  });

  const driver2 = await User.create({
    name: 'Suresh Kumar',
    email: 'driver2@rescuesync.ai',
    password: 'Password@123',
    role: 'driver',
    phone: '+91-99082-44556',
    organizationName: 'Coastal Response Transport',
  });

  const driver3 = await User.create({
    name: 'Imran Khan',
    email: 'driver3@rescuesync.ai',
    password: 'Password@123',
    role: 'driver',
    phone: '+91-99083-66778',
    organizationName: 'Deccan Rapid Couriers',
  });

  // 3. Vehicles
  const vehicle1 = await Vehicle.create({
    vehicleId: 'VEH-2026-001',
    driverId: driver1._id,
    vehicleNumber: 'TS-09-ER-4412',
    vehicleType: 'Mini Truck',
    maxCapacityKg: 2500,
    currentLoadKg: 0,
    latitude: 17.425,
    longitude: 78.545,
    isSimulatedLocation: true,
    availability: true,
    status: 'Available',
  });

  const vehicle2 = await Vehicle.create({
    vehicleId: 'VEH-2026-002',
    driverId: driver2._id,
    vehicleNumber: 'AP-31-CR-8821',
    vehicleType: 'Truck',
    maxCapacityKg: 6000,
    currentLoadKg: 0,
    latitude: 17.705,
    longitude: 83.24,
    isSimulatedLocation: true,
    availability: true,
    status: 'Available',
  });

  const vehicle3 = await Vehicle.create({
    vehicleId: 'VEH-2026-003',
    driverId: driver3._id,
    vehicleNumber: 'TS-08-RF-1109',
    vehicleType: 'Van',
    maxCapacityKg: 1200,
    currentLoadKg: 0,
    latitude: 17.475,
    longitude: 78.428,
    isSimulatedLocation: true,
    availability: true,
    status: 'Available',
  });

  // 4. Inventory
  const invItems = await Inventory.create([
    {
      supplyId: 'SUP-001',
      supplierId: supplier1._id,
      productName: 'Purified Drinking Water Cans (20L)',
      category: 'Drinking water',
      availableQuantity: 1800,
      reservedQuantity: 0,
      unit: 'cans',
      minThreshold: 200,
      warehouseLocation: supplier1.warehouseAddress,
      latitude: supplier1.warehouseLat,
      longitude: supplier1.warehouseLng,
    },
    {
      supplyId: 'SUP-002',
      supplierId: supplier1._id,
      productName: 'Ready-to-Eat Meal Packets',
      category: 'Food packets',
      availableQuantity: 3200,
      reservedQuantity: 0,
      unit: 'packets',
      minThreshold: 400,
      warehouseLocation: supplier1.warehouseAddress,
      latitude: supplier1.warehouseLat,
      longitude: supplier1.warehouseLng,
    },
    {
      supplyId: 'SUP-003',
      supplierId: supplier1._id,
      productName: 'Thermal Relief Blankets',
      category: 'Blankets',
      availableQuantity: 900,
      reservedQuantity: 0,
      unit: 'pieces',
      minThreshold: 120,
      warehouseLocation: supplier1.warehouseAddress,
      latitude: supplier1.warehouseLat,
      longitude: supplier1.warehouseLng,
    },
    {
      supplyId: 'SUP-004',
      supplierId: supplier3._id,
      productName: 'Emergency Trauma & First Aid Kits',
      category: 'First aid kits',
      availableQuantity: 450,
      reservedQuantity: 0,
      unit: 'kits',
      minThreshold: 80,
      warehouseLocation: supplier3.warehouseAddress,
      latitude: supplier3.warehouseLat,
      longitude: supplier3.warehouseLng,
    },
    {
      supplyId: 'SUP-005',
      supplierId: supplier3._id,
      productName: 'ORS & Essential Fever Medicines',
      category: 'Medicines',
      availableQuantity: 1100,
      reservedQuantity: 0,
      unit: 'boxes',
      minThreshold: 150,
      warehouseLocation: supplier3.warehouseAddress,
      latitude: supplier3.warehouseLat,
      longitude: supplier3.warehouseLng,
    },
    {
      supplyId: 'SUP-006',
      supplierId: supplier3._id,
      productName: 'Purified Drinking Water Bottles (1L Case)',
      category: 'Drinking water',
      availableQuantity: 85,
      reservedQuantity: 0,
      unit: 'cases',
      minThreshold: 100,
      warehouseLocation: supplier3.warehouseAddress,
      latitude: supplier3.warehouseLat,
      longitude: supplier3.warehouseLng,
    },
    {
      supplyId: 'SUP-007',
      supplierId: supplier2._id,
      productName: 'Waterproof Relief Tents (6-Person)',
      category: 'Tents',
      availableQuantity: 320,
      reservedQuantity: 0,
      unit: 'tents',
      minThreshold: 40,
      warehouseLocation: supplier2.warehouseAddress,
      latitude: supplier2.warehouseLat,
      longitude: supplier2.warehouseLng,
    },
    {
      supplyId: 'SUP-008',
      supplierId: supplier2._id,
      productName: 'Sona Masoori Rice & Dal Packs (5kg)',
      category: 'Rice and grains',
      availableQuantity: 1500,
      reservedQuantity: 0,
      unit: 'bags',
      minThreshold: 200,
      warehouseLocation: supplier2.warehouseAddress,
      latitude: supplier2.warehouseLat,
      longitude: supplier2.warehouseLng,
    },
    {
      supplyId: 'SUP-009',
      supplierId: supplier2._id,
      productName: 'Drinking Water Jerrycans (20L)',
      category: 'Drinking water',
      availableQuantity: 2100,
      reservedQuantity: 0,
      unit: 'cans',
      minThreshold: 250,
      warehouseLocation: supplier2.warehouseAddress,
      latitude: supplier2.warehouseLat,
      longitude: supplier2.warehouseLng,
    },
    {
      supplyId: 'SUP-010',
      supplierId: supplier2._id,
      productName: 'Family Hygiene & Sanitation Kits',
      category: 'Hygiene products',
      availableQuantity: 740,
      reservedQuantity: 0,
      unit: 'kits',
      minThreshold: 100,
      warehouseLocation: supplier2.warehouseAddress,
      latitude: supplier2.warehouseLat,
      longitude: supplier2.warehouseLng,
    },
  ]);

  // 5. Emergencies
  const emg1Data = {
    emergencyId: 'EMG-2026-001',
    title: 'Musi River Flash Flood — Chaderghat & Malakpet Basin',
    type: 'Flood',
    description:
      'Continuous monsoon cloudburst caused Musi river overflow inundating low-lying residential wards in Chaderghat and Moosarambagh. Immediate drinking water, food packets, and first aid kits required.',
    location: 'Chaderghat & Malakpet',
    district: 'Hyderabad',
    state: 'Telangana',
    latitude: 17.3725,
    longitude: 78.4961,
    affectedPopulation: 18500,
    severity: 'Critical',
    requiredSupplies: [
      { category: 'Drinking water', itemName: 'Drinking Water Cans', quantity: 900, unit: 'cans' },
      { category: 'Food packets', itemName: 'Food Packets', quantity: 1400, unit: 'packets' },
      { category: 'First aid kits', itemName: 'First Aid Kits', quantity: 180, unit: 'kits' },
      { category: 'Blankets', itemName: 'Relief Blankets', quantity: 500, unit: 'pieces' },
    ],
    hazardZones: [
      {
        name: 'Musi Inundation Zone A',
        severity: 'Critical',
        coordinates: [
          [17.378, 78.485],
          [17.381, 78.504],
          [17.369, 78.508],
          [17.367, 78.488],
        ],
        notes: '4 ft standing water reported near Chaderghat bridge',
      },
    ],
    blockedRoads: [
      {
        roadName: 'Chaderghat Causeway Bridge',
        reason: 'Bridge submerged under river overflow',
        latitude: 17.3742,
        longitude: 78.4922,
        reportedBy: 'Traffic Control Desk',
        active: true,
      },
    ],
    status: 'Under Assessment',
    createdBy: admin._id,
  };
  const p1 = computePriorityScore(emg1Data, { shortagePct: 35, weatherRiskScore: 78 });
  const emg1 = await Emergency.create({ ...emg1Data, ...p1 });

  const emg2Data = {
    emergencyId: 'EMG-2026-002',
    title: 'Coastal Cyclone Landfall Alert — Bheemili & Rushikonda Belt',
    type: 'Cyclone',
    description:
      'Severe cyclonic storm approaching north Andhra coast with 85 km/h gusts. Temporary shelters, tents, grain packs, and hygiene kits urgently staged for coastal evacuation camps.',
    location: 'Bheemunipatnam Coastal Sector',
    district: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    latitude: 17.8902,
    longitude: 83.4522,
    affectedPopulation: 12400,
    severity: 'High',
    requiredSupplies: [
      { category: 'Tents', itemName: 'Waterproof Tents', quantity: 150, unit: 'tents' },
      { category: 'Rice and grains', itemName: 'Rice & Dal Packs', quantity: 600, unit: 'bags' },
      { category: 'Drinking water', itemName: 'Water Jerrycans', quantity: 800, unit: 'cans' },
      { category: 'Hygiene products', itemName: 'Hygiene Kits', quantity: 300, unit: 'kits' },
    ],
    hazardZones: [
      {
        name: 'Coastal Surge Buffer',
        severity: 'High',
        coordinates: [
          [17.875, 83.445],
          [17.898, 83.462],
          [17.888, 83.474],
          [17.868, 83.458],
        ],
        notes: 'High tide storm surge zone',
      },
    ],
    blockedRoads: [],
    status: 'Reported',
    createdBy: admin._id,
  };
  const p2 = computePriorityScore(emg2Data, { shortagePct: 25, weatherRiskScore: 85 });
  const emg2 = await Emergency.create({ ...emg2Data, ...p2 });

  const emg3Data = {
    emergencyId: 'EMG-2026-003',
    title: 'Industrial Substation Fire & Supply Disruption — Jeedimetla',
    type: 'Fire',
    description:
      'Transformer fire disrupted local medical cold-chain storage; emergency medicines and first aid kits requested for nearby community clinic.',
    location: 'Jeedimetla Phase 3',
    district: 'Medchal-Malkajgiri',
    state: 'Telangana',
    latitude: 17.5162,
    longitude: 78.4418,
    affectedPopulation: 3200,
    severity: 'Medium',
    requiredSupplies: [
      { category: 'Medicines', itemName: 'Essential Medicines', quantity: 200, unit: 'boxes' },
      { category: 'First aid kits', itemName: 'First Aid Kits', quantity: 60, unit: 'kits' },
    ],
    hazardZones: [],
    blockedRoads: [],
    status: 'Relief In Progress',
    createdBy: admin._id,
  };
  const p3 = computePriorityScore(emg3Data, { shortagePct: 15, weatherRiskScore: 25 });
  const emg3 = await Emergency.create({ ...emg3Data, ...p3 });

  // 6. Sample Active Relief Order for emg3 so tracking/history already has realistic baseline
  const sampleOrder = await ReliefOrder.create({
    orderId: 'ORD-2026-001',
    emergencyId: emg3._id,
    supplierId: supplier3._id,
    driverId: driver3._id,
    vehicleId: vehicle3._id,
    supplyItems: [
      {
        inventoryId: invItems[4]._id,
        productName: invItems[4].productName,
        category: invItems[4].category,
        requestedQty: 200,
        allocatedQty: 200,
        unit: 'boxes',
      },
    ],
    totalRequestedQty: 200,
    totalAllocatedQty: 200,
    pickupLocation: {
      address: supplier3.warehouseAddress,
      latitude: supplier3.warehouseLat,
      longitude: supplier3.warehouseLng,
    },
    deliveryDestination: {
      address: `${emg3.location}, ${emg3.district}`,
      latitude: emg3.latitude,
      longitude: emg3.longitude,
    },
    recommendedRoute: {
      routeName: 'Kukatpally - Jeedimetla Relief Corridor',
      distanceKm: 6.4,
      estimatedTimeMin: 18,
      score: 91.5,
      waypoints: [
        [17.4849, 78.4138],
        [17.496, 78.424],
        [17.506, 78.433],
        [17.5162, 78.4418],
      ],
      source: 'Hazard-Validated Corridor Model',
      explanation: 'Direct arterial corridor clear of hazards.',
      warnings: ['Advisory recommendation only — verify ground traffic conditions.'],
      avoidsHazards: true,
    },
    estimatedTravelTimeMin: 18,
    priorityLevel: 'Medium',
    status: 'In Transit',
    inventoryReserved: true,
    approvalDetails: {
      approvedBy: admin._id,
      approvedByName: admin.name,
      approvedAt: new Date(Date.now() - 25 * 60000),
      notes: 'Approved for rapid clinic replenishment',
    },
    statusHistory: [
      { status: 'AI Proposed', changedBy: 'Relief Order Management Agent', role: 'system', note: 'Proposed from AI workflow' },
      { status: 'Approved', changedBy: admin.name, role: 'admin', note: 'Coordinator approved dispatch' },
      { status: 'Supplier Accepted', changedBy: supplier3.name, role: 'supplier', note: 'Stock packed at Kukatpally Hub' },
      { status: 'In Transit', changedBy: driver3.name, role: 'driver', note: 'Departed warehouse toward Jeedimetla' },
    ],
  });

  await Inventory.findByIdAndUpdate(invItems[4]._id, { $inc: { availableQuantity: -200, reservedQuantity: 200 } });
  await Vehicle.findByIdAndUpdate(vehicle3._id, {
    status: 'In Transit',
    availability: false,
    assignedDeliveryId: sampleOrder._id,
    currentLoadKg: 350,
    latitude: 17.501,
    longitude: 78.429,
  });

  // 7. Notifications & Activity Logs
  await Notification.create([
    {
      recipientRole: 'admin',
      type: 'New emergency',
      title: 'Critical Flood Reported in Hyderabad',
      message: `${emg1.emergencyId}: ${emg1.title} affecting ${emg1.affectedPopulation.toLocaleString()} citizens.`,
      severity: 'critical',
      relatedEntityType: 'Emergency',
      relatedEntityId: emg1.emergencyId,
    },
    {
      recipientRole: 'admin',
      type: 'Low inventory',
      title: 'Low Stock Alert: Drinking Water (1L Case)',
      message: 'Telangana MedSupply Network has only 85 cases remaining (threshold: 100).',
      severity: 'warning',
      relatedEntityType: 'Inventory',
      relatedEntityId: 'SUP-006',
    },
    {
      recipientRole: 'supplier',
      recipientId: supplier3._id,
      type: 'Low inventory',
      title: 'Low Stock Threshold Reached',
      message: 'Purified Drinking Water Bottles (1L Case) is below minimum threshold (85/100).',
      severity: 'warning',
      relatedEntityType: 'Inventory',
      relatedEntityId: 'SUP-006',
    },
    {
      recipientRole: 'driver',
      recipientId: driver3._id,
      type: 'Driver assignment',
      title: 'Active Relief Dispatch: ORD-2026-001',
      message: 'Deliver 200 boxes of Essential Medicines to Jeedimetla Phase 3.',
      severity: 'info',
      relatedEntityType: 'ReliefOrder',
      relatedEntityId: 'ORD-2026-001',
    },
  ]);

  await ActivityLog.create([
    {
      actorId: admin._id,
      actorName: admin.name,
      actorRole: 'admin',
      action: 'System Seeded',
      entityType: 'System',
      entityId: 'INIT',
      details: 'Initialized RescueSync AI database with Hyderabad & Coastal AP baseline scenarios.',
    },
    {
      actorId: driver3._id,
      actorName: driver3.name,
      actorRole: 'driver',
      action: 'Order In Transit',
      entityType: 'ReliefOrder',
      entityId: 'ORD-2026-001',
      details: 'Picked up 200 boxes from Kukatpally Medical Hub.',
    },
  ]);

  return { seeded: true, message: 'RescueSync AI database seeded successfully.' };
}

if (require.main === module) {
  const { connectDB, disconnectDB } = require('../config/db');
  connectDB()
    .then(() => seedDatabase({ force: true }))
    .then((res) => {
      console.log(res.message);
      return disconnectDB();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
