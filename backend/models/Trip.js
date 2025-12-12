// backend/models/Trip.js
const mongoose = require('mongoose');

// Subdocument lưu tọa độ
const coordSchema = new mongoose.Schema(
  {
    latitude: { type: Number },
    longitude: { type: Number },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    // Nếu chuyến là xe ghép
    isPool: { type: Boolean, default: false },
    // Số ghế tối đa (bao gồm người tạo chuyến)
    maxPassengers: { type: Number, default: 1 },
    // Thời gian chờ tối đa (phút) cho chuyến ghép (tùy chọn)
    maxWaitMinutes: { type: Number, default: 5 },
    // Các hành khách trong chuyến (có thể nhiều hơn 1 khi là xe ghép)
    passengers: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        pickupLocation: { type: String },
        pickupCoords: { type: coordSchema, default: null },
        status: {
          type: String,
          enum: ['pending', 'confirmed', 'cancelled'],
          default: 'pending',
        },
        joinedAt: { type: Date, default: Date.now },
      },
    ],
    // Chi tiết tính giá cho chuyến ghép (tính toán sau khi chốt hành khách)
    pricingBreakdown: { type: mongoose.Schema.Types.Mixed, default: null },
    // Ai là người đặt chuyến
    rider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // Tài xế nhận chuyến
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // Loại dịch vụ
    serviceType: {
      type: String,
      enum: ['bike', 'car', 'express'],
      default: 'bike',
    },

    // 👉 Địa chỉ hiển thị trên UI
    pickupLocation: {
      type: String,
      required: true,
    },
    dropoffLocation: {
      type: String,
      required: true,
    },

    // 👉 Tọa độ thực tế (để tính km, vẽ map)
    pickupCoords: {
      type: coordSchema,
      default: null,
    },
    dropoffCoords: {
      type: coordSchema,
      default: null,
    },

    // 👉 Quãng đường & giá ước tính
    distanceKm: {
      type: Number,
      default: 0,
    },
    priceEstimate: {
      type: Number,
      default: 0,
    },

    // Nếu là GrabExpress
    packageDescription: { type: String },
    receiverName: { type: String },
    receiverPhone: { type: String },

    // Ghi chú cho tài xế
    note: { type: String },

    // Trạng thái chuyến
    status: {
      type: String,
      enum: [
        'pending',        // mới tạo
        'accepted',       // tài xế đã nhận
        'driver_arrived', // tài xế tới điểm đón
        'in_progress',    // đang di chuyển
        'completed',      // hoàn thành
        'cancelled',      // đã hủy
      ],
      default: 'pending',
    },

    // 👉 Thông tin hủy chuyến
    cancellationReason: {
      type: String,
      default: null,
    },
    cancelledBy: {
      type: String,
      enum: ['rider', 'driver', 'system', null],
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },

    // Rating 2 chiều (đặt đúng theo frontend đang dùng: ratingForDriver / ratingForRider)
    ratingForDriver: {
      score: { type: Number },
      comment: { type: String },
    },
    ratingForRider: {
      score: { type: Number },
      comment: { type: String },
    },

    // Thanh toán cơ bản
    paymentMethod: {
      type: String,
      enum: ['cash', 'wallet', 'momo', 'zalopay'],
      default: 'cash',
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'paid'],
      default: 'unpaid',
    },
  },
  { timestamps: true }
);

// Virtual để tính số ghế còn trống
tripSchema.virtual('availableSeats').get(function () {
  const taken = Array.isArray(this.passengers)
    ? this.passengers.filter((p) => p.status !== 'cancelled').length
    : 0;
  return Math.max(0, (this.maxPassengers || 1) - taken);
});

// Ensure virtuals are included when converting to JSON
tripSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Trip', tripSchema);
