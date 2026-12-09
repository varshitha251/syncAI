const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema(
  {
    vehicleId: { type: String, required: true, unique: true },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    vehicleNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    vehicleType: {
      type: String,
      enum: ['Bike', 'Car', 'Van', 'Mini Truck', 'Truck'],
      required: true,
    },
    maxCapacityKg: { type: Number, required: true, min: 10 },
    currentLoadKg: { type: Number, default: 0, min: 0 },
    latitude: { type: Number, required: true, default: 17.385 },
    longitude: { type: Number, required: true, default: 78.4867 },
    isSimulatedLocation: { type: Boolean, default: true },
    availability: { type: Boolean, default: true },
    lastLocationUpdate: { type: Date, default: Date.now },
    assignedDeliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'ReliefOrder', default: null },
    status: {
      type: String,
      enum: ['Available', 'Assigned', 'In Transit', 'Under Maintenance', 'Unavailable'],
      default: 'Available',
    },
    breakdownNote: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Vehicle', vehicleSchema);
