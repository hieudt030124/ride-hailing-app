// backend/routes/trips.js
const express = require('express');
const Trip = require('../models/Trip');
const {
  authMiddleware,
  requireRider,
  requireDriver,
} = require('../middleware/auth');

const poolMatcher = require('../services/poolMatcher');

const router = express.Router();

/* ===========================
   UTILITY FUNCTIONS
   =========================== */

const toRad = (deg) => (deg * Math.PI) / 180;

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const calculatePriceEstimate = (serviceType, distanceKm = 0) => {
  const type = serviceType || 'bike';

  const pricing = {
    bike: { baseFare: 5000, perKm: 10000 },
    car: { baseFare: 10000, perKm: 15000 },
    express: { baseFare: 8000, perKm: 12000 },
  };

  const rates = pricing[type] || pricing.bike;
  const rawPrice = rates.baseFare + distanceKm * rates.perKm;

  // làm tròn 1.000đ
  return Math.round(rawPrice / 1000) * 1000;
};

const isValidCoords = (coords) => {
  return (
    coords &&
    typeof coords.latitude === 'number' &&
    typeof coords.longitude === 'number' &&
    coords.latitude >= -90 &&
    coords.latitude <= 90 &&
    coords.longitude >= -180 &&
    coords.longitude <= 180
  );
};

const isValidPhone = (phone) => {
  if (!phone) return true; // cho phép rỗng
  const phoneRegex = /^[0-9]{10,11}$/;
  return phoneRegex.test(phone.replace(/\D/g, ''));
};

/* ===========================
   RIDER ROUTES
   =========================== */

/**
 * POST /api/trips
 * Rider tạo chuyến
 */
router.post('/', authMiddleware, requireRider, async (req, res) => {
  try {
    const {
      pickupLocation,
      dropoffLocation,
      pickupCoords,
      dropoffCoords,
      serviceType,
      note,
      packageDescription,
      receiverName,
      receiverPhone,
      paymentMethod,
      distanceKm,
      priceEstimate,
      isPool,
      maxPassengers,
    } = req.body;

    // Validate cơ bản
    if (!pickupLocation || !pickupLocation.trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập điểm đón' });
    }
    if (!dropoffLocation || !dropoffLocation.trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập điểm đến' });
    }

    // Nếu là giao hàng thì bắt buộc thêm info
    if (serviceType === 'express') {
      if (!packageDescription || !packageDescription.trim()) {
        return res
          .status(400)
          .json({ message: 'Vui lòng nhập mô tả gói hàng' });
      }
      if (!receiverName || !receiverName.trim()) {
        return res
          .status(400)
          .json({ message: 'Vui lòng nhập tên người nhận' });
      }
      if (!isValidPhone(receiverPhone)) {
        return res
          .status(400)
          .json({ message: 'Số điện thoại người nhận không hợp lệ' });
      }
    }

    // Tính lại distance nếu có toạ độ
    let finalDistanceKm = distanceKm || 0;
    if (isValidCoords(pickupCoords) && isValidCoords(dropoffCoords)) {
      const calculated = calculateDistance(
        pickupCoords.latitude,
        pickupCoords.longitude,
        dropoffCoords.latitude,
        dropoffCoords.longitude
      );
      finalDistanceKm = parseFloat(calculated.toFixed(2));
    }

    // Tính lại giá nếu có distance
    let finalPriceEstimate = priceEstimate || 0;
    if (finalDistanceKm > 0) {
      finalPriceEstimate = calculatePriceEstimate(serviceType, finalDistanceKm);
    }

    const tripData = {
      rider: req.user.id,
      pickupLocation: pickupLocation.trim(),
      dropoffLocation: dropoffLocation.trim(),
      pickupCoords: isValidCoords(pickupCoords) ? pickupCoords : null,
      dropoffCoords: isValidCoords(dropoffCoords) ? dropoffCoords : null,
      serviceType: serviceType || 'bike',
      note: note ? note.trim() : '',
      packageDescription: packageDescription ? packageDescription.trim() : '',
      receiverName: receiverName ? receiverName.trim() : '',
      receiverPhone: receiverPhone ? receiverPhone.trim() : '',
      paymentMethod: paymentMethod || 'cash',
      distanceKm: finalDistanceKm,
      priceEstimate: finalPriceEstimate,
      status: 'pending',
    };

    // Nếu chuyến là xe ghép
    if (isPool) {
      const seats = Math.max(1, parseInt(maxPassengers, 10) || 1);
      tripData.isPool = true;
      tripData.maxPassengers = seats;
      tripData.passengers = [
        {
          user: req.user.id,
          pickupLocation: pickupLocation.trim(),
          pickupCoords: isValidCoords(pickupCoords) ? pickupCoords : null,
          status: 'confirmed',
        },
      ];
    }

    const trip = await Trip.create(tripData);

    // 🔌 Emit realtime cho danh sách chuyến đang chờ (tất cả driver)
    const io = req.app.get('io');
    if (io) {
      io.emit('new_trip_created', { trip });
    }

    res.status(201).json({ message: 'Tạo chuyến thành công', trip });
  } catch (err) {
    console.error('Create trip error:', err);
    res
      .status(500)
      .json({ message: 'Lỗi khi tạo chuyến', error: err.message });
  }
});

/**
 * GET /api/trips/pools/search
 * Tìm kiếm chuyến ghép phù hợp dựa trên pickup/dropoff và thời gian chờ
 */
router.get('/pools/search', authMiddleware, requireRider, async (req, res) => {
  try {
    const { pickupLat, pickupLng, dropoffLat, dropoffLng, maxWaitMinutes = 5, serviceType = 'car' } = req.query;

    if (!pickupLat || !pickupLng || !dropoffLat || !dropoffLng) {
      return res.status(400).json({ message: 'Thiếu toạ độ đón/đi' });
    }

    const pickupCoords = { latitude: parseFloat(pickupLat), longitude: parseFloat(pickupLng) };
    const dropoffCoords = { latitude: parseFloat(dropoffLat), longitude: parseFloat(dropoffLng) };

    // Lấy các chuyến pool có sẵn
    const poolTrips = await Trip.find({ isPool: true }).limit(200).lean();

    const candidates = poolMatcher.findMatchingPools({ pickupCoords, dropoffCoords, maxWaitMinutes: parseInt(maxWaitMinutes, 10), serviceType }, poolTrips);

    // Với từng candidate, tính giá tạm ước
    const results = candidates.map((c) => {
      const currentPassengers = Array.isArray(c.trip.passengers) ? c.trip.passengers : [];
      const allPassengers = currentPassengers.concat([{ pickupCoords, dropoffCoords, user: 'requesting' }]);
      const pricing = poolMatcher.computeFareSplit(c.trip, allPassengers, serviceType);
      return {
        trip: c.trip,
        detourKm: c.detourKm,
        seatsLeft: c.seatsLeft,
        pricing,
      };
    });

    res.json({ candidates: results });
  } catch (err) {
    console.error('Pool search error:', err);
    res.status(500).json({ message: 'Lỗi khi tìm chuyến ghép', error: err.message });
  }
});

/**
 * POST /api/trips/:id/join
 * Rider gửi yêu cầu tham gia xe ghép
 */
router.post('/:id/join', authMiddleware, requireRider, async (req, res) => {
  try {
    const { pickupLocation, pickupCoords, dropoffLocation, dropoffCoords } = req.body || {};

    const trip = await Trip.findById(req.params.id);
    if (!trip) return res.status(404).json({ message: 'Không tìm thấy chuyến' });

    if (!trip.isPool) {
      return res.status(400).json({ message: 'Chuyến này không phải xe ghép' });
    }

    if (['completed', 'cancelled'].includes(trip.status)) {
      return res.status(400).json({ message: 'Chuyến đã kết thúc hoặc đã huỷ' });
    }

    const already = trip.passengers.find((p) => String(p.user) === String(req.user.id));
    if (already) {
      return res.status(400).json({ message: 'Bạn đã yêu cầu/tham gia chuyến này' });
    }

    trip.passengers.push({
      user: req.user.id,
      pickupLocation: pickupLocation ? pickupLocation.trim() : null,
      pickupCoords: pickupCoords && isValidCoords(pickupCoords) ? pickupCoords : null,
      status: 'pending',
    });

    await trip.save();

    const populated = await Trip.findById(trip._id).populate('passengers.user', 'name phone');

    const io = req.app.get('io');
    if (io) {
      io.to(`trip:${trip._id}`).emit('pool_join_request', {
        tripId: trip._id,
        passenger: populated.passengers[populated.passengers.length - 1],
      });
      io.emit('new_pool_join_request', { tripId: trip._id });
    }

    res.status(200).json({ message: 'Yêu cầu tham gia đã gửi', trip: populated });
  } catch (err) {
    console.error('Join pool error:', err);
    res.status(500).json({ message: 'Lỗi khi gửi yêu cầu', error: err.message });
  }
});

/**
 * PATCH /api/trips/:id/passengers/:passId/accept
 * Tài xế chấp nhận hành khách tham gia xe ghép
 */
router.patch('/:id/passengers/:passId/accept', authMiddleware, requireDriver, async (req, res) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) return res.status(404).json({ message: 'Không tìm thấy chuyến' });

    if (!trip.isPool) return res.status(400).json({ message: 'Chuyến không phải xe ghép' });

    const driverId = trip.driver?._id || trip.driver;
    const userId = req.user.id || req.user._id;
    if (!driverId || String(driverId) !== String(userId)) {
      return res.status(403).json({ message: 'Bạn không phải tài xế chuyến này' });
    }

    const pass = trip.passengers.id(req.params.passId);
    if (!pass) return res.status(404).json({ message: 'Không tìm thấy hành khách' });

    if (pass.status === 'confirmed') {
      return res.status(400).json({ message: 'Hành khách đã được chấp nhận' });
    }

    const taken = trip.passengers.filter((p) => p.status !== 'cancelled').length;
    if ((trip.maxPassengers || 1) - taken <= 0) {
      return res.status(400).json({ message: 'Không còn ghế trống' });
    }

    pass.status = 'confirmed';

    // Tính giá lại và lưu vào trip.pricingBreakdown
    const currentPassengers = trip.passengers.map((p) => ({
      pickupCoords: p.pickupCoords,
      dropoffCoords: p.dropoffCoords || trip.dropoffCoords,
      user: p.user,
    }));
    const pricing = poolMatcher.computeFareSplit(trip, currentPassengers, trip.serviceType);
    trip.pricingBreakdown = pricing;

    await trip.save();

    const populated = await Trip.findById(trip._id).populate('passengers.user', 'name phone');

    const io = req.app.get('io');
    if (io) {
      io.to(`trip:${trip._id}`).emit('pool_passenger_accepted', { tripId: trip._id, passenger: pass });
      io.to(`trip:${trip._id}`).emit('trip_updated', { trip: populated });
    }

    res.json({ message: 'Chấp nhận hành khách thành công', trip: populated });
  } catch (err) {
    console.error('Accept passenger error:', err);
    res.status(500).json({ message: 'Lỗi khi chấp nhận hành khách', error: err.message });
  }
});

/**
 * PATCH /api/trips/:id/passengers/:passId/cancel
 * Rider hủy yêu cầu/tham gia xe ghép
 */
router.patch('/:id/passengers/:passId/cancel', authMiddleware, requireRider, async (req, res) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) return res.status(404).json({ message: 'Không tìm thấy chuyến' });

    const pass = trip.passengers.id(req.params.passId);
    if (!pass) return res.status(404).json({ message: 'Không tìm thấy hành khách' });

    if (String(pass.user) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Bạn không phải hành khách này' });
    }

    pass.status = 'cancelled';
    await trip.save();

    const populated = await Trip.findById(trip._id).populate('passengers.user', 'name phone');

    const io = req.app.get('io');
    if (io) {
      io.to(`trip:${trip._id}`).emit('pool_passenger_cancelled', { tripId: trip._id, passengerId: pass._id });
      io.to(`trip:${trip._id}`).emit('trip_updated', { trip: populated });
    }

    res.json({ message: 'Hủy tham gia thành công', trip: populated });
  } catch (err) {
    console.error('Cancel passenger error:', err);
    res.status(500).json({ message: 'Lỗi khi huỷ tham gia', error: err.message });
  }
});

/**
 * GET /api/trips/my
 * Rider xem danh sách chuyến của mình
 */
router.get('/my', authMiddleware, requireRider, async (req, res) => {
  try {
    const trips = await Trip.find({ rider: req.user.id })
      .sort({ createdAt: -1 })
      .populate('driver', 'name phone rating averageRating ratingCount');

    res.json({ trips });
  } catch (err) {
    console.error('Get rider trips error:', err);
    res.status(500).json({
      message: 'Lỗi khi lấy danh sách chuyến của bạn',
      error: err.message,
    });
  }
});

/**
 * PATCH /api/trips/:id/cancel
 * Rider huỷ chuyến
 */
router.patch('/:id/cancel', authMiddleware, requireRider, async (req, res) => {
  try {
    const { reason } = req.body || {};

    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({ message: 'Không tìm thấy chuyến' });
    }

    if (String(trip.rider) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Bạn không sở hữu chuyến này' });
    }

    if (['completed', 'cancelled'].includes(trip.status)) {
      return res
        .status(400)
        .json({ message: 'Chuyến đã kết thúc hoặc đã huỷ' });
    }

    trip.status = 'cancelled';
    trip.cancellationReason =
      reason && reason.trim().length > 0
        ? reason.trim()
        : 'Khách đã huỷ chuyến';
    trip.cancelledBy = 'rider';
    trip.cancelledAt = new Date();

    await trip.save();

    const io = req.app.get('io');
    if (io) {
      // Gửi chi tiết trip cho room của chuyến
      io.to(`trip:${trip._id}`).emit('trip_updated', { trip });

      // Gửi event trạng thái cho rider + driver
      io.to(`trip:${trip._id}`).emit('trip_status_changed', {
        tripId: trip._id,
        status: trip.status,
        reason: trip.cancellationReason,
        actor: 'rider',
        timestamp: new Date(),
      });

      // Gửi event toàn hệ thống nếu driver đang nghe danh sách waiting
      io.emit('trip_cancelled', {
        tripId: trip._id,
        reason: trip.cancellationReason,
        cancelledBy: 'rider',
      });
    }

    res.json({ message: 'Huỷ chuyến thành công', trip });
  } catch (err) {
    console.error('Cancel trip error:', err);
    res.status(500).json({
      message: 'Lỗi khi huỷ chuyến',
      error: err.message,
    });
  }
});

/**
 * POST /api/trips/:id/rate
 * Rider đánh giá tài xế
 */
router.post('/:id/rate', authMiddleware, requireRider, async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const trip = await Trip.findById(req.params.id);

    if (!trip) {
      return res.status(404).json({ message: 'Không tìm thấy chuyến' });
    }

    if (String(trip.rider) !== String(req.user.id)) {
      return res.status(403).json({ message: 'Bạn không sở hữu chuyến này' });
    }

    if (trip.status !== 'completed') {
      return res
        .status(400)
        .json({ message: 'Chỉ đánh giá được khi chuyến đã hoàn thành' });
    }

    trip.ratingForDriver = {
      score: rating,
      comment: comment || '',
    };

    await trip.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`trip:${trip._id}`).emit('trip_updated', { trip });
    }

    res.json({ message: 'Đánh giá tài xế thành công', trip });
  } catch (err) {
    console.error('Rate driver error:', err);
    res.status(500).json({
      message: 'Lỗi khi đánh giá tài xế',
      error: err.message,
    });
  }
});

/* ===========================
   DRIVER ROUTES
   =========================== */

/**
 * GET /api/trips/available
 * Tài xế xem danh sách chuyến đang chờ
 */
router.get('/available', authMiddleware, requireDriver, async (req, res) => {
  try {
    // Include normal pending trips without driver and pool trips that are still open
    const trips = await Trip.find({
      $or: [
        { status: 'pending', driver: null, isPool: { $ne: true } },
        { isPool: true, status: { $nin: ['completed', 'cancelled'] } },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('rider', 'name phone rating averageRating ratingCount')
      .lean();

    // Filter out pool trips with no seats left
    const filtered = trips.filter((t) => {
      if (!t.isPool) return true;
      const taken = Array.isArray(t.passengers)
        ? t.passengers.filter((p) => p.status !== 'cancelled').length
        : 0;
      const seats = (t.maxPassengers || 1) - taken;
      return seats > 0;
    });

    res.json({ trips: filtered });
  } catch (err) {
    console.error('Get available trips error:', err);
    res.status(500).json({
      message: 'Lỗi khi lấy danh sách chuyến đang chờ',
      error: err.message,
    });
  }
});

/**
 * PATCH /api/trips/:id/accept
 * Tài xế nhận chuyến
 */
router.patch(
  '/:id/accept',
  authMiddleware,
  requireDriver,
  async (req, res) => {
    try {
      const trip = await Trip.findById(req.params.id)
        .populate('rider', 'name phone rating averageRating ratingCount')
        .populate('driver', 'name phone rating averageRating ratingCount');

      if (!trip) {
        return res.status(404).json({ message: 'Không tìm thấy chuyến' });
      }

      if (trip.status !== 'pending' || trip.driver) {
        return res
          .status(400)
          .json({ message: 'Chuyến này đã được tài xế khác nhận' });
      }

      trip.driver = req.user.id;
      trip.status = 'accepted';
      await trip.save();

      const populatedTrip = await Trip.findById(trip._id)
        .populate('rider', 'name phone rating averageRating ratingCount')
        .populate('driver', 'name phone rating averageRating ratingCount');

      const io = req.app.get('io');
      if (io) {
        io.to(`trip:${trip._id}`).emit('trip_updated', {
          trip: populatedTrip,
        });

        io.to(`trip:${trip._id}`).emit('trip_status_changed', {
          tripId: trip._id,
          status: 'accepted',
          actor: 'driver',
          timestamp: new Date(),
        });

        io.emit('trip_accepted', {
          tripId: trip._id,
          driverId: req.user.id,
        });
      }

      res.json({ message: 'Nhận chuyến thành công', trip: populatedTrip });
    } catch (err) {
      console.error('Accept trip error:', err);
      res.status(500).json({
        message: 'Lỗi khi nhận chuyến',
        error: err.message,
      });
    }
  }
);

/**
 * PATCH /api/trips/:id/status
 * Tài xế cập nhật trạng thái chuyến
 */
router.patch('/:id/status', authMiddleware, requireDriver, async (req, res) => {
  try {
    const { status, reason } = req.body;

    if (!status) {
      return res.status(400).json({ message: 'Thiếu trạng thái' });
    }

    const trip = await Trip.findById(req.params.id).populate(
      'driver',
      '_id name phone'
    );

    if (!trip) {
      return res.status(404).json({ message: 'Không tìm thấy chuyến' });
    }

    const driverId = trip.driver?._id || trip.driver;
    const userId = req.user.id || req.user._id;

    if (!driverId || String(driverId) !== String(userId)) {
      return res
        .status(403)
        .json({ message: 'Bạn không phải tài xế chuyến này' });
    }

    const allowedStatuses = [
      'accepted',
      'driver_arrived',
      'in_progress',
      'completed',
      'cancelled',
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Trạng thái không hợp lệ' });
    }

    // Nếu tài xế hủy
    if (status === 'cancelled') {
      trip.cancellationReason =
        reason && reason.trim().length > 0
          ? reason.trim()
          : trip.cancellationReason || 'Tài xế đã huỷ chuyến';
      trip.cancelledBy = 'driver';
      trip.cancelledAt = new Date();
    }

    trip.status = status;
    await trip.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`trip:${trip._id}`).emit('trip_status_changed', {
        tripId: trip._id,
        status: trip.status,
        reason: trip.cancellationReason,
        actor: status === 'cancelled' ? 'driver' : 'driver',
        timestamp: new Date(),
      });

      io.to(`trip:${trip._id}`).emit('trip_updated', { trip });

      if (status === 'cancelled') {
        io.emit('trip_cancelled', {
          tripId: trip._id,
          reason: trip.cancellationReason,
          cancelledBy: 'driver',
        });
      }
    }

    return res.json({
      message: 'Cập nhật trạng thái thành công',
      trip,
    });
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({
      message: 'Lỗi khi cập nhật trạng thái',
      error: err.message,
    });
  }
});

/**
 * PATCH /api/trips/:id/rate-rider
 * Tài xế đánh giá rider
 */
router.patch(
  '/:id/rate-rider',
  authMiddleware,
  requireDriver,
  async (req, res) => {
    try {
      const { rating, comment } = req.body;
      const trip = await Trip.findById(req.params.id);

      if (!trip) {
        return res.status(404).json({ message: 'Không tìm thấy chuyến' });
      }

      if (String(trip.driver) !== String(req.user.id)) {
        return res
          .status(403)
          .json({ message: 'Bạn không phải tài xế chuyến này' });
      }

      if (trip.status !== 'completed') {
        return res
          .status(400)
          .json({ message: 'Chỉ đánh giá được khi chuyến đã hoàn thành' });
      }

      trip.ratingForRider = {
        score: rating,
        comment: comment || '',
      };

      await trip.save();

      const io = req.app.get('io');
      if (io) {
        io.to(`trip:${trip._id}`).emit('trip_updated', { trip });
      }

      res.json({ message: 'Đánh giá khách thành công', trip });
    } catch (err) {
      console.error('Rate rider error:', err);
      res.status(500).json({
        message: 'Lỗi khi đánh giá khách',
        error: err.message,
      });
    }
  }
);

/**
 * GET /api/trips/driver/my
 * Tài xế xem các chuyến của mình
 */
router.get('/driver/my', authMiddleware, requireDriver, async (req, res) => {
  try {
    const trips = await Trip.find({ driver: req.user.id })
      .sort({ createdAt: -1 })
      .populate('rider', 'name phone rating averageRating ratingCount');

    res.json({ trips });
  } catch (err) {
    console.error('Get driver trips error:', err);
    res.status(500).json({
      message: 'Lỗi khi lấy danh sách chuyến của tài xế',
      error: err.message,
    });
  }
});

/* ===========================
   GET /:id – ĐỂ CUỐI CÙNG
   Rider & Driver xem chi tiết chuyến
   =========================== */

router.get('/:id', authMiddleware, async (req, res) => {
  try {
    console.log(`Getting trip detail: ${req.params.id}`);
    console.log(`User ID: ${req.user.id}`);

    const trip = await Trip.findById(req.params.id)
      .populate('rider', 'name phone rating averageRating ratingCount')
      .populate('driver', 'name phone rating averageRating ratingCount');

    if (!trip) {
      console.warn(`Trip not found: ${req.params.id}`);
      return res.status(404).json({ message: 'Không tìm thấy chuyến' });
    }

    const riderId = trip.rider?._id || trip.rider;
    const driverId = trip.driver?._id || trip.driver;
    const userId = req.user.id || req.user._id;

    console.log('Authorization check:', {
      userId: String(userId),
      riderId: riderId ? String(riderId) : null,
      driverId: driverId ? String(driverId) : null,
    });

    const isRider = riderId && String(riderId) === String(userId);
    const isDriver = driverId && String(driverId) === String(userId);

    if (!isRider && !isDriver) {
      console.warn(
        `Unauthorized access attempt. User: ${userId}, Rider: ${riderId}, Driver: ${driverId}`
      );
      return res.status(403).json({
        message: 'Bạn không có quyền xem chuyến này',
      });
    }

    console.log('Trip detail retrieved successfully');
    res.json({ trip });
  } catch (err) {
    console.error('Get trip error:', err);
    res.status(500).json({
      message: 'Lỗi khi lấy chi tiết chuyến',
      error: err.message,
    });
  }
});

module.exports = router;
