const express = require('express');
const multer = require('multer');
const path = require('path');
const Inventory = require('../models/Inventory');
const User = require('../models/User');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { emitNotification, logActivity, getSocketIO } = require('../utils/notifier');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../../uploads')),
  filename: (req, file, cb) => {
    const safeExt = path.extname(file.originalname).toLowerCase();
    cb(null, `supply-${Date.now()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) return cb(new Error('Only PNG, JPG, JPEG, or WEBP images allowed.'));
    cb(null, true);
  },
});

// List registered suppliers + inventory summary
router.get('/suppliers', authenticate, async (req, res) => {
  try {
    const suppliers = await User.find({ role: 'supplier' }).select('-password').sort({ createdAt: -1 });
    const items = await Inventory.find({});
    const enriched = suppliers.map((s) => {
      const ownItems = items.filter((i) => i.supplierId.toString() === s._id.toString());
      const totalUnits = ownItems.reduce((acc, i) => acc + i.availableQuantity, 0);
      return {
        ...s.toObject(),
        itemCount: ownItems.length,
        totalAvailableUnits: totalUnits,
      };
    });
    res.json({ suppliers: enriched });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get inventory
router.get('/', authenticate, async (req, res) => {
  try {
    const { category, status, mine, search } = req.query;
    const filter = {};
    if (req.user.role === 'supplier' || mine === 'true') {
      filter.supplierId = req.user._id;
    }
    if (category && category !== 'All') filter.category = category;
    if (status && status !== 'All') filter.availabilityStatus = status;
    if (search) {
      filter.$or = [
        { productName: { $regex: search, $options: 'i' } },
        { supplyId: { $regex: search, $options: 'i' } },
        { warehouseLocation: { $regex: search, $options: 'i' } },
      ];
    }

    const items = await Inventory.find(filter)
      .populate('supplierId', 'name email organizationName warehouseName warehouseAddress phone')
      .sort({ lastUpdated: -1 });

    res.json({ items });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Add supply item (Supplier or Admin)
router.post('/', authenticate, authorizeRoles('supplier', 'admin'), upload.single('image'), async (req, res) => {
  try {
    const qty = Number(req.body.availableQuantity);
    if (Number.isNaN(qty) || qty < 0) {
      return res.status(400).json({ message: 'Available quantity must be a non-negative number.' });
    }

    const count = await Inventory.countDocuments();
    const supplyId = `SUP-${String(count + 1).padStart(3, '0')}`;
    const supplierId = req.user.role === 'admin' && req.body.supplierId ? req.body.supplierId : req.user._id;

    const imageUrl = req.file ? `/uploads/${req.file.filename}` : req.body.imageUrl || '';

    const item = await Inventory.create({
      supplyId,
      supplierId,
      productName: req.body.productName,
      category: req.body.category,
      availableQuantity: qty,
      reservedQuantity: 0,
      unit: req.body.unit || 'units',
      minThreshold: Number(req.body.minThreshold ?? 50),
      warehouseLocation: req.body.warehouseLocation || req.user.warehouseAddress || 'Main Depot',
      latitude: Number(req.body.latitude ?? req.user.warehouseLat ?? 17.385),
      longitude: Number(req.body.longitude ?? req.user.warehouseLng ?? 78.4867),
      expiryDate: req.body.expiryDate || null,
      imageUrl,
    });

    if (item.availabilityStatus === 'Low Stock' || item.availabilityStatus === 'Out of Stock') {
      await emitNotification({
        recipientRole: 'admin',
        type: 'Low inventory',
        title: `Low Stock Added: ${item.productName}`,
        message: `${item.supplyId} has ${item.availableQuantity} ${item.unit} available.`,
        severity: 'warning',
        relatedEntityType: 'Inventory',
        relatedEntityId: item.supplyId,
      });
    }

    await logActivity({
      actor: req.user,
      action: 'Supply Added',
      entityType: 'Inventory',
      entityId: item.supplyId,
      details: `${item.productName} (${item.availableQuantity} ${item.unit})`,
    });

    const io = getSocketIO();
    if (io) io.emit('inventory:updated', item);

    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update supply stock
router.put('/:id', authenticate, authorizeRoles('supplier', 'admin'), async (req, res) => {
  try {
    const item = await Inventory.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Inventory item not found.' });

    if (req.user.role === 'supplier' && item.supplierId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only update your own warehouse inventory.' });
    }

    if (req.body.availableQuantity !== undefined) {
      const qty = Number(req.body.availableQuantity);
      if (Number.isNaN(qty) || qty < 0) {
        return res.status(400).json({ message: 'Available quantity cannot be negative.' });
      }
      item.availableQuantity = qty;
    }

    const fields = ['productName', 'category', 'unit', 'minThreshold', 'warehouseLocation', 'latitude', 'longitude', 'expiryDate'];
    for (const f of fields) {
      if (req.body[f] !== undefined) item[f] = req.body[f];
    }

    await item.save();

    if (item.availabilityStatus !== 'Available') {
      await emitNotification({
        recipientRole: 'admin',
        type: 'Low inventory',
        title: `${item.availabilityStatus}: ${item.productName}`,
        message: `${item.supplyId} now has ${item.availableQuantity} ${item.unit} available.`,
        severity: item.availabilityStatus === 'Out of Stock' ? 'critical' : 'warning',
        relatedEntityType: 'Inventory',
        relatedEntityId: item.supplyId,
      });
    }

    const io = getSocketIO();
    if (io) io.emit('inventory:updated', item);

    res.json({ item });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Delete supply item (only if no reserved stock)
router.delete('/:id', authenticate, authorizeRoles('supplier', 'admin'), async (req, res) => {
  try {
    const item = await Inventory.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Inventory item not found.' });
    if (req.user.role === 'supplier' && item.supplierId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    if (item.reservedQuantity > 0) {
      return res.status(400).json({ message: 'Cannot delete inventory item with active reserved orders.' });
    }
    await item.deleteOne();
    res.json({ message: 'Inventory item deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
