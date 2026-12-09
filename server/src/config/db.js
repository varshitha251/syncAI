const mongoose = require('mongoose');

let memoryServer = null;

async function connectDB() {
  const uri = process.env.MONGODB_URI && process.env.MONGODB_URI.trim();
  const useMemory = process.env.USE_IN_MEMORY_DB !== 'false';

  if (uri) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
      console.log('[DB] Connected to MongoDB Atlas');
      return { mode: 'atlas' };
    } catch (err) {
      console.warn('[DB] MongoDB Atlas connection failed:', err.message);
      if (!useMemory) throw err;
    }
  }

  if (useMemory) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    console.log('[DB] Connected to local MongoDB Memory Server (zero-config academic mode)');
    return { mode: 'memory' };
  }

  throw new Error('No MONGODB_URI provided and USE_IN_MEMORY_DB is disabled.');
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
