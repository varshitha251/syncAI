const mongoose = require('mongoose');

const requiredSupplySchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    itemName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, default: 'units' },
  },
  { _id: false }
);

const hazardZoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    severity: { type: String, enum: ['Moderate', 'High', 'Critical'], default: 'High' },
    coordinates: { type: [[Number]], required: true }, // [[lat, lng], ...]
    notes: { type: String, default: '' },
  },
  { _id: true }
);

const blockedRoadSchema = new mongoose.Schema(
  {
    roadName: { type: String, required: true },
    reason: { type: String, required: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    reportedBy: { type: String, default: 'System' },
    reportedAt: { type: Date, default: Date.now },
    active: { type: Boolean, default: true },
  },
  { _id: true }
);

const emergencySchema = new mongoose.Schema(
  {
    emergencyId: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: [
        'Flood',
        'Cyclone',
        'Earthquake',
        'Landslide',
        'Heavy rainfall',
        'Fire',
        'Supply chain disruption',
        'Other emergencies',
      ],
      required: true,
    },
    description: { type: String, required: true },
    location: { type: String, required: true },
    district: { type: String, required: true },
    state: { type: String, required: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    affectedPopulation: { type: Number, required: true, min: 0 },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'High',
    },
    requiredSupplies: [requiredSupplySchema],
    hazardZones: [hazardZoneSchema],
    blockedRoads: [blockedRoadSchema],
    reportedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['Reported', 'Under Assessment', 'Relief In Progress', 'Resolved'],
      default: 'Reported',
    },
    priorityScore: { type: Number, default: 0, min: 0, max: 100 },
    priorityFactors: {
      severity: { type: Number, default: 0 },
      population: { type: Number, default: 0 },
      shortage: { type: Number, default: 0 },
      weatherRisk: { type: Number, default: 0 },
      accessibility: { type: Number, default: 0 },
    },
    priorityOverride: {
      overridden: { type: Boolean, default: false },
      score: { type: Number, default: null },
      reason: { type: String, default: '' },
      overriddenBy: { type: String, default: '' },
      overriddenAt: { type: Date, default: null },
    },
    isSimulated: { type: Boolean, default: false },
    simulationScenario: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Emergency', emergencySchema);
