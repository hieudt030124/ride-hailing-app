const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Trip = require('../models/Trip');
const { authMiddleware, requireAdmin } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/admin/stats
 * Returns simple statistics: counts of users by role, active users, trips, revenue
 */
router.get('/stats', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const riders = await User.countDocuments({ role: 'rider' });
    const drivers = await User.countDocuments({ role: 'driver' });
    const merchants = await User.countDocuments({ role: 'merchant' });
    const admins = await User.countDocuments({ role: 'admin' });
    const activeUsers = await User.countDocuments({ isActive: true });

    const totalTrips = await Trip.countDocuments();
    const completedTrips = await Trip.countDocuments({ status: 'completed' });

    const revenueAgg = await Trip.aggregate([
      { $match: { status: 'completed', paymentStatus: 'paid' } },
      { $group: { _id: null, total: { $sum: '$priceEstimate' } } },
    ]);

    const totalRevenue = (revenueAgg[0] && revenueAgg[0].total) || 0;

    res.json({
      users: { riders, drivers, merchants, admins, active: activeUsers },
      trips: { total: totalTrips, completed: completedTrips },
      revenue: totalRevenue,
    });
  } catch (err) {
    console.error('Admin stats error:', err.message);
    res.status(500).json({ message: 'Lỗi server khi lấy thống kê' });
  }
});

/**
 * GET /api/admin/users
 * Query: page, limit, role, search
 */
router.get('/users', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1'));
    const limit = Math.min(200, Math.max(5, parseInt(req.query.limit || '20')));
    const role = req.query.role;
    const search = req.query.search;

    const filter = {};
    if (role) filter.role = role;
    if (search) {
      const q = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: q }, { email: q }, { phone: q }];
    }

    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .select('-passwordHash')
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ createdAt: -1 });

    res.json({ page, limit, total, users });
  } catch (err) {
    console.error('Admin list users error:', err.message);
    res.status(500).json({ message: 'Lỗi server khi lấy danh sách người dùng' });
  }
});

/**
 * GET /api/admin/users/:id
 */
router.get('/users/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    res.json({ user });
  } catch (err) {
    console.error('Admin get user error:', err.message);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

/**
 * POST /api/admin/users
 * body: { name, phone, email, password, role, driverProfile, merchantProfile }
 */
router.post('/users', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { name, phone, email, password, role, driverProfile, merchantProfile } = req.body;
    if (!name || (!phone && !email) || !password) {
      return res.status(400).json({ message: 'Chưa đủ thông tin tạo người dùng' });
    }

    // allow admin to create any role
    const allowedRoles = ['rider', 'driver', 'merchant', 'admin'];
    const userRole = allowedRoles.includes(role) ? role : 'rider';

    const orConditions = [];
    if (phone) orConditions.push({ phone });
    if (email) orConditions.push({ email });

    const existing = await User.findOne({ $or: orConditions });
    if (existing) return res.status(400).json({ message: 'Số điện thoại hoặc email đã tồn tại' });

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = {
      name,
      phone,
      email,
      passwordHash,
      role: userRole,
      authProvider: 'local',
    };

    if (userRole === 'driver' && driverProfile) newUser.driverProfile = driverProfile;
    if (userRole === 'merchant' && merchantProfile) newUser.merchantProfile = merchantProfile;

    const user = await User.create(newUser);
    const userObj = user.toObject();
    delete userObj.passwordHash;
    res.status(201).json({ message: 'Tạo người dùng thành công', user: userObj });
  } catch (err) {
    console.error('Admin create user error:', err.message);
    res.status(500).json({ message: 'Lỗi server khi tạo người dùng' });
  }
});

/**
 * PATCH /api/admin/users/:id
 */
router.patch('/users/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const up = { ...req.body };
    if (up.password) {
      up.passwordHash = await bcrypt.hash(up.password, 10);
      delete up.password;
    }

    // Disallow certain direct updates
    delete up._id;
    delete up.createdAt;
    delete up.updatedAt;

    // Prevent admin demoting/removing own role accidentally
    if (String(req.user._id) === String(req.params.id) && up.role && up.role !== 'admin') {
      return res.status(400).json({ message: 'Bạn không thể thay đổi role của chính mình' });
    }

    const user = await User.findByIdAndUpdate(req.params.id, up, { new: true }).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    res.json({ message: 'Cập nhật thành công', user });
  } catch (err) {
    console.error('Admin update user error:', err.message);
    res.status(500).json({ message: 'Lỗi server khi cập nhật người dùng' });
  }
});

/**
 * DELETE /api/admin/users/:id
 * Query param: hard=true for physical delete
 */
router.delete('/users/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const hard = req.query.hard === 'true';
    if (String(req.user._id) === String(req.params.id)) {
      return res.status(400).json({ message: 'Bạn không thể xóa/vô hiệu hóa chính mình' });
    }
    if (hard) {
      await User.findByIdAndDelete(req.params.id);
      return res.json({ message: 'Xóa người dùng thành công (vĩnh viễn)' });
    }

    const user = await User.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true }).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    res.json({ message: 'Vô hiệu hóa người dùng thành công', user });
  } catch (err) {
    console.error('Admin delete user error:', err.message);
    res.status(500).json({ message: 'Lỗi server khi xóa người dùng' });
  }
});

module.exports = router;
