const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const Trip = require('../models/Trip');

/**
 * GET /api/payments/my
 * Rider xem lịch sử giao dịch
 */
router.get('/my', authMiddleware, async (req, res) => {
  try {
    const trips = await Trip.find({
      rider: req.user.id,
      status: { $in: ['completed', 'cancelled'] },
    }).sort({ updatedAt: -1 });

    const transactions = trips.map((trip) => ({
      id: trip._id,
      type: trip.status === 'completed' ? 'trip' : 'refund',
      title:
        trip.status === 'completed'
          ? 'Thanh toán chuyến đi'
          : 'Hoàn tiền chuyến huỷ',
      amount:
        trip.status === 'completed'
          ? trip.priceEstimate
          : Math.round(trip.priceEstimate * 0.5),
      status: 'success',
      createdAt: trip.updatedAt,
    }));

    res.json({ transactions });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi lấy giao dịch' });
  }
});

/**
 * POST /api/payments/momo/link
 * Liên kết ví MoMo (mock)
 */
router.post('/momo/link', authMiddleware, async (req, res) => {
  const { phone } = req.body;

  if (!phone) {
    return res.status(400).json({ message: 'Thiếu số điện thoại MoMo' });
  }

  res.json({
    message: 'Liên kết MoMo thành công (mock)',
    momoPhone: phone,
  });
});

module.exports = router;
