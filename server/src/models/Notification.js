const mongoose = require('mongoose');

const NOTIFICATION_TYPES = [
  'New emergency',
  'Critical weather warning',
  'Low inventory',
  'New relief order',
  'Supplier acceptance',
  'Driver assignment',
  'Route change',
  'Reported roadblock',
  'Delivery delay',
  'Delivery completion',
  'AI workflow completion',
  'AI workflow failure',
];

const notificationSchema = new mongoose.Schema(
  {
    recipientRole: { type: String, enum: ['all', 'admin', 'supplier', 'driver'], default: 'all' },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    severity: { type: String, enum: ['info', 'warning', 'critical', 'success'], default: 'info' },
    relatedEntityType: { type: String, default: '' },
    relatedEntityId: { type: String, default: '' },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
