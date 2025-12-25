// mobile-app/services/socket.js
import { io } from 'socket.io-client';
import AppConfig from '../config';

/**
 * ⚠️ PHẢI TRÙNG VỚI LAN_URL TRONG services/api.js (NHƯNG KHÔNG CÓ /api)
 *
 * Nếu trong services/api.js bạn dùng:
 *   const LAN_URL = 'http://192.168.50.220:4000';
 *
 * Thì ở đây:
 */
const SOCKET_URL = AppConfig.SOCKET_URL;

let socket = null;

/**
 * Kết nối Socket.IO (singleton)
 * @param {string} token - JWT token (nếu có)
 * @returns {Socket} socket instance
 */
export const connectSocket = (token) => {
  // Nếu đã có socket và đang connected → dùng lại, tránh tạo nhiều connection
  if (socket && socket.connected) {
    console.log('✅ Reuse existing socket connection:', socket.id);
    return socket;
  }

  console.log('🔌 Connecting to socket server:', SOCKET_URL);

  socket = io(SOCKET_URL, {
    // Gửi token lên server qua query (nếu backend muốn verify)
    query: { token },

    // Reconnection options
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    reconnectionAttempts: 5,

    // KHÔNG ép transports để Socket.IO tự chọn (polling → websocket)
    // transports: ['websocket'],
  });

  // ==== Event listeners cơ bản ====

  socket.on('connect', () => {
    console.log('✅ Socket connected:', socket.id);
  });

  socket.on('disconnect', (reason) => {
    console.log('❌ Socket disconnected. Reason:', reason);
  });

  socket.on('connect_error', (error) => {
    console.log('⚠️ Socket connect error:', error.message);
  });

  socket.on('error', (error) => {
    console.log('⚠️ Socket error:', error);
  });

  return socket;
};

/**
 * Lấy socket instance hiện tại
 * @returns {Socket|null}
 */
export const getSocket = () => {
  return socket;
};

/**
 * Chủ động disconnect socket
 */
export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    console.log('🔌 Socket manually disconnected');
    socket = null;
  }
};

/**
 * Emit 1 event lên server
 * @param {string} eventName
 * @param {*} data
 */
export const emitEvent = (eventName, data) => {
  if (socket && socket.connected) {
    socket.emit(eventName, data);
  } else {
    console.warn('⚠️ Cannot emit, socket not connected:', eventName);
  }
};

/**
 * Lắng nghe event từ server
 * @param {string} eventName
 * @param {Function} callback
 */
export const onEvent = (eventName, callback) => {
  if (!socket) {
    console.warn('⚠️ Socket not initialized, cannot listen:', eventName);
    return;
  }
  socket.on(eventName, callback);
};

/**
 * Bỏ lắng nghe event
 * @param {string} eventName
 * @param {Function} callback
 */
export const offEvent = (eventName, callback) => {
  if (!socket) return;
  socket.off(eventName, callback);
};
