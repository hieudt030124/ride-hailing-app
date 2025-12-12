// backend/routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');

const router = express.Router();
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// --------------------
// Helper: Generate JWT
// --------------------
function generateToken(user) {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * POST /api/auth/register
 * body: { name, phone, email, password, role, driverProfile, merchantProfile }
 * role cho phép: rider | driver | merchant
 * (admin sẽ tạo bằng tay, không cho user tự đăng ký)
 */
router.post('/register', async (req, res) => {
  try {
    const { name, phone, email, password, role, driverProfile, merchantProfile } = req.body;

    if (!name || !password || (!phone && !email)) {
      return res
        .status(400)
        .json({ message: 'Vui lòng nhập tên, mật khẩu và ít nhất phone hoặc email' });
    }

    // chỉ cho phép 3 role: rider, driver, merchant
    const allowedRoles = ['rider', 'driver', 'merchant'];
    const userRole = allowedRoles.includes(role) ? role : 'rider';

    // kiểm tra trùng phone/email (chỉ check field nào có gửi lên)
    const orConditions = [];
    if (phone) orConditions.push({ phone });
    if (email) orConditions.push({ email });

    if (orConditions.length === 0) {
      return res
        .status(400)
        .json({ message: 'Cần ít nhất một trong phone hoặc email để đăng ký' });
    }

    const existing = await User.findOne({ $or: orConditions });
    if (existing) {
      return res
        .status(400)
        .json({ message: 'Số điện thoại hoặc email đã tồn tại trong hệ thống' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUserData = {
      name,
      phone,
      email,
      passwordHash,
      role: userRole,
      authProvider: 'local',
    };

    // nếu là driver thì có thể kèm driverProfile
    if (userRole === 'driver' && driverProfile) {
      newUserData.driverProfile = driverProfile;
    }

    // nếu là merchant thì có thể kèm merchantProfile
    if (userRole === 'merchant' && merchantProfile) {
      newUserData.merchantProfile = merchantProfile;
    }

    const user = await User.create(newUserData);
    const token = generateToken(user);

    const userObj = user.toObject();
    delete userObj.passwordHash;

    res.status(201).json({
      message: 'Đăng ký thành công',
      token,
      user: userObj,
    });
  } catch (err) {
    console.error('Register error:', err.message);
    res.status(500).json({ message: 'Lỗi server khi đăng ký', error: err.message });
  }
});

/**
 * POST /api/auth/login
 * body (linh hoạt): 
 *  - { phoneOrEmail, password }  hoặc
 *  - { phone, password }         hoặc
 *  - { email, password }
 */
router.post('/login', async (req, res) => {
  try {
    const { phoneOrEmail, phone, email, password } = req.body;

    const identifier = phoneOrEmail || phone || email;

    if (!identifier || !password) {
      return res
        .status(400)
        .json({ message: 'Vui lòng nhập số điện thoại/email và mật khẩu' });
    }

    const user = await User.findOne({
      $or: [{ phone: identifier }, { email: identifier }],
    });

    if (!user) {
      return res.status(400).json({ message: 'Sai tài khoản hoặc mật khẩu' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Tài khoản đã bị khóa' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash || '');
    if (!isMatch) {
      return res.status(400).json({ message: 'Sai tài khoản hoặc mật khẩu' });
    }

    const token = generateToken(user);

    const userObj = user.toObject();
    delete userObj.passwordHash;

    res.json({
      message: 'Đăng nhập thành công',
      token,
      user: userObj,
    });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ message: 'Lỗi server khi đăng nhập', error: err.message });
  }
});

/**
 * POST /api/auth/google
 * body: { idToken }
 */
router.post('/google', async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({ message: 'Thiếu idToken từ Google' });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const googleId = payload.sub;
    const email = payload.email;
    const name = payload.name || email;

    let user = await User.findOne({
      $or: [{ googleId }, { email }],
    });

    if (!user) {
      // tạo mới user rider đăng nhập bằng Google
      user = await User.create({
        name,
        email,
        googleId,
        authProvider: 'google',
        role: 'rider',
        isActive: true,
      });
    } else {
      // đồng bộ thông tin Google
      if (!user.googleId) user.googleId = googleId;
      if (user.authProvider !== 'google') user.authProvider = 'google';
      await user.save();
    }

    const token = generateToken(user);

    const userObj = user.toObject();
    delete userObj.passwordHash;

    res.json({
      message: 'Đăng nhập Google thành công',
      token,
      user: userObj,
    });
  } catch (err) {
    console.error('Google auth error:', err.message);
    res.status(500).json({ message: 'Lỗi khi xác thực Google', error: err.message });
  }
});

module.exports = router;
