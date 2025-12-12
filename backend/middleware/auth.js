// backend/middleware/auth.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Middleware xác thực JWT
 * - Lấy token từ header Authorization: Bearer <token>
 * - Verify
 * - Tìm user trong DB
 * - Gắn user vào req.user
 */
const authMiddleware = async (req, res, next) => {
  try {
    let token = null;

    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    }

    if (!token) {
      return res.status(401).json({ message: 'Không có token, truy cập bị từ chối' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // bỏ passwordHash cho an toàn
    const user = await User.findById(decoded.id).select('-passwordHash');

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Người dùng không hợp lệ hoặc đã bị khóa' });
    }

    // gắn full user vào req.user
    req.user = user;

    // Nếu bạn muốn kiểu nhẹ hơn:
    // req.userInfo = {
    //   id: user._id,
    //   role: user.role,
    //   name: user.name,
    //   phone: user.phone,
    // };

    next();
  } catch (err) {
    console.error('Auth error:', err.message);
    return res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn' });
  }
};

// alias cho hợp với code cũ
const protect = authMiddleware;

/**
 * Middleware kiểm tra role
 * Dùng: requireRole('admin') hoặc requireRole('driver', 'admin')
 */
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Chưa xác thực user' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Không có quyền truy cập' });
    }

    next();
  };
};

// Shortcut cho từng loại user
const requireRider = requireRole('rider');
const requireDriver = requireRole('driver');
const requireMerchant = requireRole('merchant');
const requireAdmin = requireRole('admin');

module.exports = {
  authMiddleware,
  protect,        // dùng tên nào cũng được
  requireRole,
  requireRider,
  requireDriver,
  requireMerchant,
  requireAdmin,
};
