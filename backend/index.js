// server.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();
const connectDB = require('./config/db');

// ====== APP INIT ======
const app = express();
const PORT = process.env.PORT || 4000;

// ====== DATABASE ======
connectDB();

// ====== MIDDLEWARE ======
app.use(cors());
app.use(express.json());

// ====== TEST ROUTE ======
app.get('/', (req, res) => {
  res.json({ message: 'Ride Hailing Backend API is running 🚕' });
});

// ====== ROUTES ======
app.use('/api/auth', require('./routes/auth'));
app.use('/api/trips', require('./routes/trips'));
app.use('/api/payments', require('./routes/payments')); // ✅ ĐÚNG CHỖ
app.use('/api/admin', require('./routes/admin'));

// ====== CREATE HTTP SERVER ======
const server = http.createServer(app);

// ====== SOCKET.IO SETUP ======
const io = new Server(server, {
  cors: {
    origin: '*', // TODO: Sau deploy khoá lại domain
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  },
});

// Gắn io để dùng trong routes (req.app.get('io'))
app.set('io', io);

// ====== SOCKET.IO HANDLERS ======
io.on('connection', (socket) => {
  console.log('🔌 Client connected:', socket.id);

  /* ===== JOIN / LEAVE TRIP ROOM ===== */
  socket.on('join_trip', ({ tripId }) => {
    if (!tripId) return;
    const room = `trip:${tripId}`;
    socket.join(room);
    console.log(`👥 ${socket.id} joined ${room}`);
    // Acknowledge join for client debug
    socket.emit('joined_trip', { tripId });
  });

  socket.on('leave_trip', ({ tripId }) => {
    if (!tripId) return;
    socket.leave(`trip:${tripId}`);
  });

  /* ===== DRIVER LOCATION ===== */
  socket.on('driver_location', ({ tripId, coords }) => {
    if (!tripId || !coords) return;

    socket.to(`trip:${tripId}`).emit('driver_location_update', {
      tripId,
      coords,
      timestamp: new Date(),
    });
  });

  /* ===== TRIP STATUS ===== */
  socket.on('trip_status_change', ({ tripId, status, driverId }) => {
    if (!tripId || !status) return;

    io.to(`trip:${tripId}`).emit('trip_status_changed', {
      tripId,
      status,
      driverId,
      timestamp: new Date(),
    });
  });

  /* ===== CHAT ===== */
  socket.on('trip_chat_message', ({ tripId, senderId, senderRole, text }) => {
    if (!tripId || !text) return;

    console.log(`💬 [Socket] Received chat from ${socket.id} for trip:${tripId} -> ${text}`);

    const message = {
      tripId,
      senderId,
      senderRole,
      text,
      timestamp: new Date().toISOString(),
    };

    io.to(`trip:${tripId}`).emit('trip_chat_message', message);
    console.log(`💬 [Socket] Emitted chat to room trip:${tripId}`);
  });

  socket.on('disconnect', () => {
    console.log('❌ Client disconnected:', socket.id);
  });

  socket.on('error', (error) => {
    console.error('❌ Socket error:', error);
  });
});

// ====== START SERVER ======
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Socket.IO enabled`);
});
