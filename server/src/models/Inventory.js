const mongoose = require('mongoose');

const SUPPLY_CATEGORIES = [
  'Drinking water',
  'Food packets',
  'Rice and grains',
  'Medicines',
  'First aid kits',
  'Blankets',
  'Clothes',
  'Tents',
  'Hygiene products',
  'Emergency equipment',
  'Other essential supplies',
];

const inventorySchema = new mongoose.Schema(
  {
    supplyId: { type: String, required: true, unique: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    productName: { type: String, required: true, trim: true },
    category: { type: String, enum: SUPPLY_CATEGORIES, required: true },
    availableQuantity: { type: Number, required: true, min: 0 },
    reservedQuantity: { type: Number, default: 0, min: 0 },
    unit: { type: String, required: true, default: 'units' },
    minThreshold: { type: Number, default: 50, min: 0 },
    warehouseLocation: { type: String, required: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    expiryDate: { type: Date, default: null },
    imageUrl: { type: String, default: '' },
    availabilityStatus: {
      type: String,
      enum: ['Available', 'Low Stock', 'Out of Stock'],
      default: 'Available',
    },
    lastUpdated: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

inventorySchema.pre('save', function (next) {
  if (this.availableQuantity < 0) this.availableQuantity = 0;
  if (this.reservedQuantity < 0) this.reservedQuantity = 0;
  if (this.availableQuantity === 0) {
    this.availabilityStatus = 'Out of Stock';
  } else if (this.availableQuantity <= this.minThreshold) {
    this.availabilityStatus = 'Low Stock';
  } else {
    this.availabilityStatus = 'Available';
  }
  this.lastUpdated = new Date();
  next();
});

module.exports = mongoose.model('Inventory', inventorySchema);
module.exports.SUPPLY_CATEGORIES = SUPPLY_CATEGORIES;
