// mobile-app/services/api.js (UPDATED - Axios)
import { Platform } from 'react-native';
import axios from 'axios';
import AppConfig from '../config';

// Use config (allow overriding with app manifest extra or process.env)
// For web, we still use localhost:4000 by default to allow local dev with expo web.
const DEFAULT_WEB_URL = process.env.WEB_API_URL || 'http://localhost:4000';
const BASE_URL = Platform.OS === 'web' ? DEFAULT_WEB_URL : AppConfig.API_URL;
const API_URL = `${BASE_URL}/api`;

/* ====================== AUTH ====================== */

/**
 * Đăng ký người dùng
 */
export async function registerUser(data) {
  try {
    const res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Đăng ký thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Đăng ký thất bại');
  }
}

/**
 * Đăng nhập người dùng
 */
export async function loginUser(data) {
  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Đăng nhập thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Đăng nhập thất bại');
  }
}

/**
 * Google OAuth
 */
export async function loginWithGoogle(idToken) {
  try {
    const res = await fetch(`${API_URL}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Đăng nhập Google thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Đăng nhập Google thất bại');
  }
}

/* ====================== TRIPS – RIDER ====================== */

/**
 * Rider tạo chuyến
 */
export async function createTrip(data, token) {
  try {
    const res = await fetch(`${API_URL}/trips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Tạo chuyến thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Tạo chuyến thất bại');
  }
}

/**
 * Rider xem lịch sử chuyến của mình
 */
export async function getRiderTrips(token) {
  try {
    const res = await fetch(`${API_URL}/trips/my`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Lấy lịch sử chuyến thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Lấy lịch sử chuyến thất bại');
  }
}

/**
 * Lấy chi tiết chuyến (Rider/Driver) - AXIOS VERSION
 */
export async function getTripDetail(tripId, token) {
  try {
    console.log(`📍 Fetching trip detail: ${tripId}`);
    
    const res = await axios.get(`${API_URL}/trips/${tripId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    console.log(`✅ Trip detail response:`, res.data);
    return res.data; // { trip }
  } catch (err) {
    console.error(`❌ getTripDetail error:`, err.response?.data || err.message);
    throw new Error(
      err.response?.data?.message || 'Không thể lấy chi tiết chuyến'
    );
  }
}

/**
 * Rider hủy chuyến
 */
export async function cancelTrip(tripId, reason, token) {
  try {
    const res = await fetch(`${API_URL}/trips/${tripId}/cancel`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reason }),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Hủy chuyến thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Hủy chuyến thất bại');
  }
}

/**
 * Rider đánh giá tài xế
 */
export async function rateDriver(tripId, score, comment, token) {
  try {
    const res = await fetch(`${API_URL}/trips/${tripId}/rate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ score, comment }),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Đánh giá thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Đánh giá thất bại');
  }
}

/* ====================== TRIPS – DRIVER ====================== */

/**
 * Driver lấy danh sách chuyến đang chờ (pending)
 */
export async function getAvailableTrips(token, filters = {}) {
  try {
    const queryParams = new URLSearchParams();
    if (filters.serviceType) queryParams.append('serviceType', filters.serviceType);
    if (filters.vehicleType) queryParams.append('vehicleType', filters.vehicleType);
    if (filters.page) queryParams.append('page', filters.page);
    if (filters.limit) queryParams.append('limit', filters.limit);

    const url = queryParams.toString()
      ? `${API_URL}/trips/available?${queryParams.toString()}`
      : `${API_URL}/trips/available`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Lấy danh sách chuyến thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Lấy danh sách chuyến thất bại');
  }
}

/**
 * Driver nhận chuyến (PATCH)
 */
export async function acceptTrip(tripId, token) {
  try {
    console.log(`🚗 Accepting trip: ${tripId}`);
    
    const res = await fetch(`${API_URL}/trips/${tripId}/accept`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    console.log(`✅ Accept response:`, json);
    
    if (!res.ok) {
      console.error(`❌ Accept error:`, json);
      throw new Error(json.message || 'Nhận chuyến thất bại');
    }
    return json;
  } catch (err) {
    console.error(`❌ acceptTrip error:`, err.message);
    throw new Error(err.message || 'Nhận chuyến thất bại');
  }
}

/**
 * Driver cập nhật trạng thái
 * Statuses: 'accepted' | 'driver_arrived' | 'in_progress' | 'completed' | 'cancelled'
 */
export async function updateTripStatus(tripId, status, token, additionalData = {}) {
  try {
    console.log(`📝 Updating trip status: ${tripId} → ${status}`);
    
    const res = await fetch(`${API_URL}/trips/${tripId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status, ...additionalData }),
    });

    const json = await res.json();
    console.log(`✅ Status update response:`, json);
    
    if (!res.ok) {
      console.error(`❌ Status update error:`, json);
      throw new Error(json.message || 'Cập nhật trạng thái thất bại');
    }
    return json;
  } catch (err) {
    console.error(`❌ updateTripStatus error:`, err.message);
    throw new Error(err.message || 'Cập nhật trạng thái thất bại');
  }
}

/**
 * Driver xem lịch sử chuyến hoàn thành & tổng thu nhập
 */
export async function getDriverTrips(token, filters = {}) {
  try {
    const queryParams = new URLSearchParams();
    if (filters.status) queryParams.append('status', filters.status);
    if (filters.page) queryParams.append('page', filters.page);
    if (filters.limit) queryParams.append('limit', filters.limit);

    const url = queryParams.toString()
      ? `${API_URL}/trips/driver/my?${queryParams.toString()}`
      : `${API_URL}/trips/driver/my`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Lấy lịch sử chuyến thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Lấy lịch sử chuyến thất bại');
  }
}

/**
 * Driver đánh giá khách
 */
export async function rateRider(tripId, score, comment, token) {
  try {
    const res = await fetch(`${API_URL}/trips/${tripId}/rate-rider`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ score, comment }),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Đánh giá thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Đánh giá thất bại');
  }
}

/* ====================== PAYMENTS / TRANSACTIONS ====================== */

/**
 * Rider xem các giao dịch của mình
 * (Thanh toán chuyến đi, hoàn tiền, ví MoMo…)
 */
export async function getMyTransactions(token) {
  try {
    const res = await fetch(`${API_URL}/payments/my`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Không thể lấy giao dịch');
    }
    return json; // { transactions: [] }
  } catch (err) {
    throw new Error(err.message || 'Không thể lấy giao dịch');
  }
}

/**
 * Liên kết ví MoMo (mock – chuẩn bị cho tích hợp thật)
 */
export async function linkMomoWallet(phone, token) {
  try {
    const res = await fetch(`${API_URL}/payments/momo/link`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ phone }),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Liên kết MoMo thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Liên kết MoMo thất bại');
  }
}

/**
 * Rider tìm kiếm chuyến ghép phù hợp
 */
export async function searchPoolTrips({ pickupCoords, dropoffCoords, maxWaitMinutes = 5, serviceType = 'car' }, token) {
  try {
    const params = new URLSearchParams();
    params.append('pickupLat', pickupCoords.latitude);
    params.append('pickupLng', pickupCoords.longitude);
    params.append('dropoffLat', dropoffCoords.latitude);
    params.append('dropoffLng', dropoffCoords.longitude);
    params.append('maxWaitMinutes', String(maxWaitMinutes));
    params.append('serviceType', serviceType);

    const res = await fetch(`${API_URL}/trips/pools/search?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Tìm chuyến ghép thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Tìm chuyến ghép thất bại');
  }
}

/**
 * Rider gửi yêu cầu tham gia xe ghép
 */
export async function joinPoolTrip(tripId, data = {}, token) {
  try {
    const res = await fetch(`${API_URL}/trips/${tripId}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Gửi yêu cầu tham gia thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Gửi yêu cầu tham gia thất bại');
  }
}

/**
 * Driver chấp nhận hành khách
 */
export async function acceptPassenger(tripId, passId, token) {
  try {
    const res = await fetch(`${API_URL}/trips/${tripId}/passengers/${passId}/accept`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Chấp nhận hành khách thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Chấp nhận hành khách thất bại');
  }
}

/**
 * Rider hủy tham gia chuyến ghép
 */
export async function cancelPassenger(tripId, passId, token) {
  try {
    const res = await fetch(`${API_URL}/trips/${tripId}/passengers/${passId}/cancel`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Hủy tham gia thất bại');
    }
    return json;
  } catch (err) {
    throw new Error(err.message || 'Hủy tham gia thất bại');
  }
}

/* ====================== ADMIN ====================== */

/**
 * Lấy thống kê để hiển thị trên admin dashboard
 */
export async function getAdminStats(token) {
  try {
    const res = await fetch(`${API_URL}/admin/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể lấy thống kê');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể lấy thống kê');
  }
}

/**
 * Lấy danh sách users cho admin
 */
export async function getAdminUsers({ page = 1, limit = 20, role, search } = {}, token) {
  try {
    const params = new URLSearchParams();
    params.append('page', String(page));
    params.append('limit', String(limit));
    if (role) params.append('role', role);
    if (search) params.append('search', search);

    const res = await fetch(`${API_URL}/admin/users?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể lấy danh sách người dùng');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể lấy danh sách người dùng');
  }
}

export async function createAdminUser(data, token) {
  try {
    const res = await fetch(`${API_URL}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể tạo người dùng');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể tạo người dùng');
  }
}

export async function updateAdminUser(userId, data, token) {
  try {
    const res = await fetch(`${API_URL}/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể cập nhật người dùng');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể cập nhật người dùng');
  }
}

export async function deleteAdminUser(userId, token, hard = false) {
  try {
    const url = `${API_URL}/admin/users/${userId}${hard ? '?hard=true' : ''}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể xóa người dùng');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể xóa người dùng');
  }
}

/* ====================== USER PROFILE ====================== */

/**
 * Update current user profile
 */
export async function updateUserProfile(data, token) {
  try {
    const res = await fetch(`${API_URL}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể cập nhật thông tin');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể cập nhật thông tin');
  }
}

/**
 * Delete (soft) current user account
 */
export async function deleteMyAccount(token) {
  try {
    const res = await fetch(`${API_URL}/users/me`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể xoá tài khoản');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể xoá tài khoản');
  }
}

/* ====================== MOMO PAYMENTS ====================== */

export async function createMomoIntent({ tripId, amount }, token) {
  try {
    const res = await fetch(`${API_URL}/payments/momo/create-intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tripId, amount }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể tạo payment intent');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể tạo payment intent');
  }
}

export async function getMomoStatus(txId, token) {
  try {
    const res = await fetch(`${API_URL}/payments/momo/status/${txId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Không thể lấy trạng thái');
    return json;
  } catch (err) {
    throw new Error(err.message || 'Không thể lấy trạng thái');
  }
}