const mongoose = require('mongoose');

const ORDER_STATUSES = [
  'AI Proposed',
  'Pending Approval',
  'Approved',
  'Supplier Accepted',
  'Ready for Pickup',
  'Driver Assigned',
  'Picked Up',
  'In Transit',
  'Delivered',
  'Rejected',
  'Cancelled',
];

const orderItemSchema = new mongoose.Schema(
  {
    inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' },
    productName: { type: String, required: true },
    category: { type: String, required: true },
    requestedQty: { type: Number, required: true, min: 1 },
    allocatedQty: { type: Number, required: true, min: 0 },
    unit: { type: String, default: 'units' },
  },
  { _id: false }
);

const routeSchema = new mongoose.Schema(
  {
    routeName: { type: String, default: 'Primary Recommended Route' },
    distanceKm: { type: Number, default: 0 },
    estimatedTimeMin: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
    waypoints: { type: [[Number]], default: [] }, // [[lat, lng], ...]
    source: { type: String, default: 'OpenRouteService / Simulation Graph' },
    explanation: { type: String, default: '' },
    warnings: { type: [String], default: [] },
    avoidsHazards: { type: Boolean, default: true },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    changedBy: { type: String, default: 'System' },
    role: { type: String, default: 'system' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const reliefOrderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true },
    emergencyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Emergency', required: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    supplyItems: [orderItemSchema],
    totalRequestedQty: { type: Number, default: 0 },
    totalAllocatedQty: { type: Number, default: 0 },
    unfulfilledItems: [
      {
        category: String,
        itemName: String,
        shortfallQty: Number,
        unit: String,
      },
    ],
    pickupLocation: {
      address: String,
      latitude: Number,
      longitude: Number,
    },
    deliveryDestination: {
      address: String,
      latitude: Number,
      longitude: Number,
    },
    recommendedRoute: routeSchema,
    alternativeRoutes: [routeSchema],
    estimatedTravelTimeMin: { type: Number, default: 0 },
    priorityLevel: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'High',
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'AI Proposed' },
    inventoryReserved: { type: Boolean, default: false },
    approvalDetails: {
      approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      approvedByName: { type: String, default: '' },
      approvedAt: { type: Date, default: null },
      notes: { type: String, default: '' },
    },
    statusHistory: [statusHistorySchema],
    deliveryProofNote: { type: String, default: '' },
    deliveredAt: { type: Date, default: null },
    workflowRunId: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ReliefOrder', reliefOrderSchema);
module.exports.ORDER_STATUSES = ORDER_STATUSES;
