const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');

let ioInstance = null;

function setSocketIO(io) {
  ioInstance = io;
}

function getSocketIO() {
  return ioInstance;
}

async function emitNotification({
  recipientRole = 'all',
  recipientId = null,
  type,
  title,
  message,
  severity = 'info',
  relatedEntityType = '',
  relatedEntityId = '',
}) {
  const notif = await Notification.create({
    recipientRole,
    recipientId,
    type,
    title,
    message,
    severity,
    relatedEntityType,
    relatedEntityId,
  });

  if (ioInstance) {
    if (recipientId) {
      ioInstance.to(`user:${recipientId.toString()}`).emit('notification:new', notif);
    } else if (recipientRole === 'all') {
      ioInstance.emit('notification:new', notif);
    } else {
      ioInstance.to(`role:${recipientRole}`).emit('notification:new', notif);
    }
  }
  return notif;
}

async function logActivity({ actor, action, entityType = '', entityId = '', details = '' }) {
  const entry = await ActivityLog.create({
    actorId: actor?._id || null,
    actorName: actor?.name || 'System',
    actorRole: actor?.role || 'system',
    action,
    entityType,
    entityId,
    details,
  });
  if (ioInstance) {
    ioInstance.to('role:admin').emit('activity:new', entry);
  }
  return entry;
}

module.exports = { setSocketIO, getSocketIO, emitNotification, logActivity };
