require('dotenv').config();
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const { connectDB } = require('./config/db');
const { seedDatabase } = require('./seed/seed');
const { verifySocketToken } = require('./middleware/auth');
const { setSocketIO } = require('./utils/notifier');

const authRoutes = require('./routes/authRoutes');
const emergencyRoutes = require('./routes/emergencyRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const orderRoutes = require('./routes/orderRoutes');
const aiRoutes = require('./routes/aiRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:')) {
        return cb(null, true);
      }
      return cb(null, true); // Permissive for academic deployment previews
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'RescueSync AI Backend', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/emergencies', emergencyRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Socket.IO with JWT Auth & Role-Based Rooms
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT'],
  },
});

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  const user = await verifySocketToken(token);
  if (!user) {
    return next(new Error('Unauthorized Socket.IO connection'));
  }
  socket.user = user;
  next();
});

io.on('connection', (socket) => {
  const user = socket.user;
  socket.join(`user:${user._id.toString()}`);
  socket.join(`role:${user.role}`);
  console.log(`[Socket.IO] Connected: ${user.name} (${user.role})`);

  socket.on('disconnect', () => {
    // Cleanup handled automatically
  });
});

setSocketIO(io);

const PORT = process.env.PORT || 5000;

async function startServer() {
  await connectDB();
  const seedResult = await seedDatabase({ force: false });
  if (seedResult.seeded) {
    console.log('[Seed] Initialized academic dataset (admin@rescuesync.ai / Admin@123)');
  }
  server.listen(PORT, () => {
    console.log(`[Server] RescueSync AI Express + Socket.IO running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RescueSync AI Server:', err);
  process.exit(1);
});
