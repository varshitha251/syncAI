const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticate, getJwtSecret } = require('../middleware/auth');
const { logActivity } = require('../utils/notifier');

const router = express.Router();

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    organizationName: user.organizationName,
    warehouseName: user.warehouseName,
    warehouseAddress: user.warehouseAddress,
    warehouseLat: user.warehouseLat,
    warehouseLng: user.warehouseLng,
    createdAt: user.createdAt,
  };
}

// Public Registration: Supplier and Driver ONLY
router.post('/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      phone,
      organizationName,
      warehouseName,
      warehouseAddress,
      warehouseLat,
      warehouseLng,
    } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: 'Name, email, password, and role are required.' });
    }

    if (!['supplier', 'driver'].includes(role)) {
      return res.status(403).json({
        message: 'Public registration is restricted to Supplier and Driver roles only. Admin accounts are provisioned securely.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long.' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role,
      phone: phone || '',
      organizationName: organizationName || '',
      warehouseName: role === 'supplier' ? warehouseName || `${name.trim()} Depot` : '',
      warehouseAddress: role === 'supplier' ? warehouseAddress || 'Hyderabad, Telangana' : '',
      warehouseLat: role === 'supplier' && warehouseLat ? Number(warehouseLat) : 17.385,
      warehouseLng: role === 'supplier' && warehouseLng ? Number(warehouseLng) : 78.4867,
    });

    await logActivity({
      actor: user,
      action: 'User Registered',
      entityType: 'User',
      entityId: user._id.toString(),
      details: `${user.role.toUpperCase()} account registered: ${user.email}`,
    });

    const token = signToken(user);
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Registration failed.' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Login failed.' });
  }
});

// Current User Profile
router.get('/me', authenticate, async (req, res) => {
  return res.json({ user: sanitizeUser(req.user) });
});

// Update Profile
router.put('/profile', authenticate, async (req, res) => {
  try {
    const allowed = [
      'name',
      'phone',
      'organizationName',
      'warehouseName',
      'warehouseAddress',
      'warehouseLat',
      'warehouseLng',
    ];
    const updates = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const updated = await User.findByIdAndUpdate(req.user._id, updates, { new: true }).select('-password');
    await logActivity({
      actor: updated,
      action: 'Profile Updated',
      entityType: 'User',
      entityId: updated._id.toString(),
      details: `Updated profile information`,
    });

    return res.json({ user: sanitizeUser(updated), message: 'Profile updated successfully.' });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to update profile.' });
  }
});

module.exports = router;
