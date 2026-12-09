const mongoose = require('mongoose');

const appSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    priorityWeights: {
      severity: { type: Number, default: 30 },
      population: { type: Number, default: 25 },
      shortage: { type: Number, default: 20 },
      weatherRisk: { type: Number, default: 15 },
      accessibility: { type: Number, default: 10 },
    },
    routeWeights: {
      distance: { type: Number, default: 35 },
      travelTime: { type: Number, default: 25 },
      hazardExposure: { type: Number, default: 25 },
      vehicleSuitability: { type: Number, default: 15 },
    },
    weatherRefreshMinutes: { type: Number, default: 5, min: 1, max: 60 },
    defaultSupplyAssumptions: {
      waterLitersPerPerson: { type: Number, default: 3 },
      foodPacketsPerPerson: { type: Number, default: 2 },
      medicalKitPer100People: { type: Number, default: 2 },
      blanketPer4People: { type: Number, default: 1 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AppSettings', appSettingsSchema);
