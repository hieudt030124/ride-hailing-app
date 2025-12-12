// backend/models/User.js
const mongoose = require('mongoose');


// ----------------------
// Saved Location Schema
// ----------------------
const SavedLocationSchema = new mongoose.Schema({
  label: { type: String, trim: true },
  address: { type: String, trim: true },
  latitude: Number,
  longitude: Number,
});


// ----------------------
// Driver Profile Schema
// ----------------------
const DriverProfileSchema = new mongoose.Schema({
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },

  licenseNumber: String,
  idCardNumber: String,

  vehicle: {
    type: {
      type: String, // bike, car4, car7...
    },
    brand: String,
    plateNumber: String,
    color: String,
  },

  // Vị trí tài xế theo dạng GeoJSON
  currentLocation: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: {
      type: [Number], // [lng, lat]
      default: [0, 0],
    },
  },

  isOnline: { type: Boolean, default: false },

  ratingAverage: { type: Number, default: 5 },
  ratingCount: { type: Number, default: 0 },
});

// Tạo index để query tài xế gần nhất bằng $near
DriverProfileSchema.index({ currentLocation: '2dsphere' });



// ----------------------
// Merchant Profile Schema
// ----------------------
const MerchantProfileSchema = new mongoose.Schema({
  name: String,
  address: String,
  type: {
    type: String,
    enum: ['food', 'mart', 'other'],
  },
});



// ----------------------
// MAIN USER SCHEMA
// ----------------------
const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },

    phone: { type: String, trim: true },
    email: { type: String, trim: true },

    passwordHash: String,

    role: {
      type: String,
      enum: ['rider', 'driver', 'merchant', 'admin'],
      default: 'rider',
    },

    isActive: { type: Boolean, default: true },

    // Google Login
    googleId: String,
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },

    avatarUrl: String,

    // Lưu vị trí ưa thích
    savedLocations: [SavedLocationSchema],

    // Hồ sơ tài xế (nếu role = driver)
    driverProfile: DriverProfileSchema,

    // Hồ sơ cửa hàng (nếu role = merchant)
    merchantProfile: MerchantProfileSchema,

    // Rewards
    rewardPoints: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', UserSchema);
