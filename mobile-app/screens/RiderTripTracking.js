// mobile-app/screens/RiderTripTracking.js
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  Linking,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { getTripDetail, cancelTrip, rateDriver } from '../services/api';
import { connectSocket } from '../services/socket';

export default function RiderTripTracking({ route, navigation }) {
  const { user, token, tripId, initialTrip } = route.params || {};

  const [trip, setTrip] = useState(initialTrip || null);
  const [loading, setLoading] = useState(!initialTrip);
  const [error, setError] = useState('');
  const [driverCoords, setDriverCoords] = useState(null);

  // Rating state
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratingScore, setRatingScore] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingLoading, setRatingLoading] = useState(false);

  const [region, setRegion] = useState({
    latitude: 16.047079,
    longitude: 108.20623,
    latitudeDelta: 0.04,
    longitudeDelta: 0.04,
  });

  /* ===========================
     FETCH TRIP DETAIL (initial load)
     =========================== */

  const fetchTripDetail = async (showError = false) => {
    try {
      const res = await getTripDetail(tripId, token);
      setTrip(res.trip);
      setError('');

      // Set map region từ pickup location
      if (res.trip.pickupCoords && res.trip.pickupCoords.latitude) {
        setRegion((prev) => ({
          ...prev,
          latitude: res.trip.pickupCoords.latitude,
          longitude: res.trip.pickupCoords.longitude,
        }));
      }
    } catch (err) {
      console.error('❌ fetchTripDetail error:', err.message);
      if (showError) setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Lần đầu vào màn: fetch trip detail
  useEffect(() => {
    if (tripId && token) {
      fetchTripDetail(true);
    }
  }, [tripId, token]);

  /* ===========================
     TOKEN VALIDATION
     =========================== */

  useEffect(() => {
    if (!token) {
      Alert.alert('Phiên hết hạn', 'Vui lòng đăng nhập lại để tiếp tục', [
        {
          text: 'Đăng nhập',
          onPress: () => navigation.replace('Login'),
        },
      ]);
    }
  }, [token]);

  /* ===========================
     SOCKET.IO REALTIME
     =========================== */

  useEffect(() => {
    if (!tripId || !token) return;

    const socket = connectSocket(token);

    // Join room cho chuyến này
    socket.emit('join_trip', { tripId });
    console.log('✅ Joined room trip:' + tripId);

    // Lắng nghe cập nhật chuyến từ server
    const onTripUpdated = (payload) => {
      if (payload.trip) {
        console.log('⚡ trip_updated:', payload.trip._id);
        setTrip(payload.trip);

        // Update map region nếu có tọa độ mới
        if (payload.trip.pickupCoords && payload.trip.pickupCoords.latitude) {
          setRegion((prev) => ({
            ...prev,
            latitude: payload.trip.pickupCoords.latitude,
            longitude: payload.trip.pickupCoords.longitude,
          }));
        }
      }
    };

    // Lắng nghe thay đổi trạng thái chuyến (từ driver)
    const onStatusChanged = (payload) => {
      console.log('⚡ trip_status_changed:', payload.status);
      setTrip((prev) =>
        prev
          ? {
              ...prev,
              status: payload.status,
            }
          : prev
      );
    };

    // Pool-specific events
    const onPoolPassengerAccepted = (payload) => {
      if (payload.tripId !== tripId) return;
      console.log('⚡ pool_passenger_accepted', payload);
      // Nếu hành khách là bạn -> thông báo
      const passenger = payload.passenger;
      const myId = user?.id || user?._id;
      // Chat messages: show lightweight notification when not in chat
      const onChatMessage = (message) => {
        if (message.tripId !== tripId) return;
        console.log('💬 [Rider] chat message received:', message);
        const myId = user?.id || user?._id;
        if (String(message.senderId) === String(myId)) return; // ignore my own

        Alert.alert(
          `Tin nhắn từ ${message.senderRole === 'driver' ? 'tài xế' : 'hành khách'}`,
          message.text,
          [
            { text: 'Đóng' },
            { text: 'Mở chat', onPress: () => navigation.navigate('TripChat', { user, token, tripId, otherUser: trip.driver, userRole: 'rider' }) },
          ]
        );
      };

      socket.on('trip_chat_message', onChatMessage);
      if (passenger && String(passenger.user) === String(myId)) {
        Alert.alert('Đã được chấp nhận', 'Bạn đã được tài xế chấp nhận tham gia chuyến');
      }
      // Refresh trip
      fetchTripDetail(false);
    };

    const onPoolPassengerCancelled = (payload) => {
      if (payload.tripId !== tripId) return;
      console.log('⚡ pool_passenger_cancelled', payload);
      fetchTripDetail(false);
    };

    const onPoolJoinRequest = (payload) => {
      if (payload.tripId !== tripId) return;
      console.log('⚡ pool_join_request', payload);
      // If you are driver, show notification
      const myId = user?.id || user?._id;
      if (trip.driver && String(trip.driver) === String(myId)) {
        Alert.alert('Yêu cầu tham gia mới', 'Có hành khách mới yêu cầu tham gia chuyến của bạn');
      }
      fetchTripDetail(false);
    };

    // Lắng nghe vị trí tài xế realtime
    // 🔴 LƯU Ý: backend emit 'driver_location_update' nên ở đây phải nghe đúng tên đó
    const onDriverLocation = (payload) => {
      if (payload.tripId !== tripId) return;
      console.log('📍 driver_location_update:', payload.coords);
      setDriverCoords(payload.coords);
    };

    socket.on('trip_updated', onTripUpdated);
    socket.on('trip_status_changed', onStatusChanged);
    socket.on('driver_location_update', onDriverLocation);
    socket.on('pool_passenger_accepted', onPoolPassengerAccepted);
    socket.on('pool_passenger_cancelled', onPoolPassengerCancelled);
    socket.on('pool_join_request', onPoolJoinRequest);

    // Cleanup
    return () => {
      socket.off('trip_updated', onTripUpdated);
      socket.off('trip_status_changed', onStatusChanged);
      socket.off('driver_location_update', onDriverLocation);
      socket.off('pool_passenger_accepted', onPoolPassengerAccepted);
      socket.off('pool_passenger_cancelled', onPoolPassengerCancelled);
      socket.off('pool_join_request', onPoolJoinRequest);
      socket.emit('leave_trip', { tripId });
      console.log('👋 Left room trip:' + tripId);
    };
  }, [tripId, token]);

  /* ===========================
     HANDLERS
        socket.off('trip_chat_message', onChatMessage);
     =========================== */

  /**
   * Hủy chuyến
   */
  const handleCancelTrip = async () => {
    if (!token) {
      Alert.alert('Lỗi', 'Token không hợp lệ, vui lòng đăng nhập lại.');
      return;
    }

    Alert.alert(
      'Xác nhận hủy chuyến',
      'Bạn có chắc chắn muốn hủy chuyến này?',
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'Hủy chuyến',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              const reason = 'Khách hủy chuyến';
              await cancelTrip(tripId, reason, token);
              Alert.alert('Thành công', 'Chuyến đã được hủy', [
                {
                  text: 'OK',
                  onPress: () => navigation.goBack(),
                },
              ]);
            } catch (err) {
              Alert.alert('Lỗi', err.message || 'Không thể hủy chuyến');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  /**
   * Gửi đánh giá tài xế
   */
  const handleSubmitRating = async () => {
    if (ratingScore === 0) {
      Alert.alert('Vui lòng chọn sao');
      return;
    }

    try {
      setRatingLoading(true);
      await rateDriver(tripId, ratingScore, ratingComment, token);
      Alert.alert('Cảm ơn', 'Đánh giá của bạn đã được lưu');
      setShowRatingModal(false);
      setRatingScore(0);
      setRatingComment('');
      // Refresh trip data
      fetchTripDetail(false);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    } finally {
      setRatingLoading(false);
    }
  };

  /**
   * Gọi tài xế (hiện tại hiển thị số - nếu muốn dùng Linking gọi thật có thể thêm sau)
   */
  const handleCallDriver = () => {
    const driverPhone = trip.driver?.phone;
    if (!driverPhone) {
      Alert.alert('Thông báo', 'Chưa có số điện thoại tài xế.');
      return;
    }
    // Thực hiện cuộc gọi thông qua Linking
    Linking.openURL(`tel:${driverPhone}`).catch(() => {
      Alert.alert('Lỗi', 'Không thể mở ứng dụng gọi điện.');
    });
  };

  /**
   * Mở chat với tài xế
   */
  const handleOpenChat = () => {
    if (!trip || !trip._id || !trip.driver) {
      Alert.alert('Lỗi', 'Không có thông tin tài xế để bắt đầu chat.');
      return;
    }

    navigation.navigate('TripChat', {
      user,
      token,
      tripId: trip._id,
      otherUser: trip.driver,
      userRole: 'rider',
    });
  };

  /**
   * Quay về trang chính
   */
  const handleBackHome = () => {
    navigation.navigate('RiderHome', { user, token });
  };

  /* ===========================
     RENDER HELPERS
     =========================== */

  if (loading && !trip) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#043915" />
        <Text style={{ marginTop: 8 }}>Đang tải thông tin chuyến...</Text>
      </View>
    );
  }

  if (!trip) {
    return (
      <View style={styles.center}>
        <Text>Không tìm thấy chuyến.</Text>
        {error ? (
          <Text style={{ marginTop: 4, color: 'red' }}>{error}</Text>
        ) : null}
      </View>
    );
  }

  const hasDriver = !!trip.driver;
  const driverName = trip.driver?.name || 'Đang tìm tài xế...';
  const driverPhone = trip.driver?.phone || '';
  const status = trip.status;

  const pickupAddress =
    typeof trip.pickupLocation === 'string'
      ? trip.pickupLocation
      : trip.pickupLocation?.address || 'Điểm đón';

  const dropoffAddress =
    typeof trip.dropoffLocation === 'string'
      ? trip.dropoffLocation
      : trip.dropoffLocation?.address || 'Điểm đến';

  const pickupCoords =
    trip.pickupCoords && trip.pickupCoords.latitude
      ? {
          latitude: trip.pickupCoords.latitude,
          longitude: trip.pickupCoords.longitude,
        }
      : null;

  const dropoffCoords =
    trip.dropoffCoords && trip.dropoffCoords.latitude
      ? {
          latitude: trip.dropoffCoords.latitude,
          longitude: trip.dropoffCoords.longitude,
        }
      : null;

  const renderStatusText = () => {
    switch (status) {
      case 'pending':
        return 'Đang tìm tài xế cho bạn...';
      case 'accepted':
        return 'Tài xế đã nhận chuyến. Đang di chuyển đến điểm đón.';
      case 'driver_arrived':
        return 'Tài xế đã đến điểm đón. Vui lòng ra xe!';
      case 'in_progress':
        return 'Bạn đang trên chuyến đi.';
      case 'completed':
        return 'Chuyến đi đã hoàn thành. Cảm ơn bạn đã sử dụng dịch vụ!';
      case 'cancelled':
        return 'Chuyến đã bị huỷ.';
      default:
        return `Trạng thái: ${status}`;
    }
  };

  const serviceLabel = () => {
    switch (trip.serviceType) {
      case 'bike':
        return 'Xe máy';
      case 'car':
        return 'Ô tô';
      case 'express':
        return 'Giao hàng';
      default:
        return trip.serviceType || 'N/A';
    }
  };

  /* ===========================
     RENDER
     =========================== */

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Theo dõi chuyến</Text>
        <Text style={styles.headerSubtitle}>
          Khách: {user?.name || 'Bạn'}
        </Text>
      </View>

      {/* Map */}
      <View style={styles.mapWrapper}>
        <MapView
          style={styles.map}
          region={region}
          onRegionChangeComplete={setRegion}
        >
          {/* Điểm đón */}
          {pickupCoords && (
            <Marker
              coordinate={pickupCoords}
              title="Điểm đón"
              description={pickupAddress}
              pinColor="green"
            />
          )}

          {/* Điểm đến */}
          {dropoffCoords && (
            <Marker
              coordinate={dropoffCoords}
              title="Điểm đến"
              description={dropoffAddress}
              pinColor="red"
            />
          )}

          {/* 📍 Vị trí tài xế (realtime) */}
          {driverCoords && (
            <Marker
              coordinate={driverCoords}
              title="Vị trí tài xế"
              description={driverName}
            >
              <View style={styles.driverMarker}>
                <MaterialIcons name="two-wheeler" size={24} color="#043915" />
              </View>
            </Marker>
          )}
        </MapView>
      </View>

      {/* Info Card */}
      <View style={styles.bottomPanel}>
        {/* Status */}
        <View style={styles.statusRow}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color="#4C763B"
          />
          <Text style={styles.statusText}>{renderStatusText()}</Text>
        </View>

        {/* Driver Info Card */}
        <View style={styles.driverCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitial}>
                {driverName ? driverName[0] : '?'}
              </Text>
            </View>
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={styles.driverName}>{driverName}</Text>
              {driverPhone ? (
                <Text style={styles.driverPhone}>{driverPhone}</Text>
              ) : (
                <Text style={styles.driverPhoneMuted}>
                  Tài xế sẽ hiển thị khi nhận chuyến
                </Text>
              )}
              {/* 📍 Hiển thị tọa độ tài xế (nếu có) */}
              {driverCoords && (
                <Text style={styles.driverLocationText}>
                  📍 {driverCoords.latitude.toFixed(5)},{' '}
                  {driverCoords.longitude.toFixed(5)}
                </Text>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.callBtn, !hasDriver && { backgroundColor: '#B0BEC5' }]}
            onPress={handleCallDriver}
            disabled={!hasDriver}
          >
            <Ionicons name="call-outline" size={18} color="#fff" />
            <Text style={styles.callText}>Gọi</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chatBtn, !hasDriver && { opacity: 0.5 }]}
            onPress={handleOpenChat}
            disabled={!hasDriver}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color="#043915" />
            <Text style={styles.chatText}>Nhắn tin</Text>
          </TouchableOpacity>
        </View>

        {/* Trip summary */}
        <View style={styles.tripInfo}>
          <View style={styles.row}>
            <Ionicons name="location-outline" size={18} color="#4C763B" />
            <Text style={styles.addrText}>{pickupAddress}</Text>
          </View>
          <View style={styles.row}>
            <Ionicons name="flag-outline" size={18} color="#4C763B" />
            <Text style={styles.addrText}>{dropoffAddress}</Text>
          </View>

          <View style={[styles.row, { marginTop: 6 }]}>
            <MaterialIcons name="directions-bike" size={18} color="#4C763B" />
            <Text style={styles.addrText}>
              Loại dịch vụ: {serviceLabel()}
            </Text>
          </View>

          {trip.priceEstimate ? (
            <View style={[styles.row, { marginTop: 4 }]}>
              <Ionicons name="cash-outline" size={18} color="#4C763B" />
              <Text style={styles.addrText}>
                Giá ước tính: {trip.priceEstimate.toLocaleString('vi-VN')} đ
              </Text>
            </View>
          ) : null}

          {trip.distanceKm ? (
            <View style={[styles.row, { marginTop: 4 }]}>
              <Ionicons name="swap-vertical-outline" size={18} color="#4C763B" />
              <Text style={styles.addrText}>
                Khoảng cách: {trip.distanceKm} km
              </Text>
            </View>
          ) : null}
        </View>

        {/* Rating section - hiển thị khi chuyến hoàn thành */}
        {trip.status === 'completed' && !trip.ratingForDriver && (
          <TouchableOpacity
            style={styles.rateBtn}
            onPress={() => setShowRatingModal(true)}
          >
            <Ionicons name="star-outline" size={20} color="#FFA500" />
            <Text style={styles.rateBtnText}>Đánh giá tài xế</Text>
          </TouchableOpacity>
        )}

        {trip.ratingForDriver && (
          <View style={styles.ratedBox}>
            <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
            <Text style={styles.ratedText}>
              Bạn đã đánh giá {trip.ratingForDriver.score} sao
            </Text>
          </View>
        )}

        {/* Cancel button - chỉ hiển thị khi chuyến chưa hoàn thành */}
        {!['completed', 'cancelled'].includes(trip.status) && (
          <TouchableOpacity
            style={styles.cancelTripBtn}
            onPress={handleCancelTrip}
          >
            <Ionicons name="close-outline" size={18} color="#D32F2F" />
            <Text style={styles.cancelTripText}>Hủy chuyến</Text>
          </TouchableOpacity>
        )}

        {/* Button back home */}
        {['completed', 'cancelled'].includes(trip.status) && (
          <TouchableOpacity style={styles.backBtn} onPress={handleBackHome}>
            <Text style={styles.backText}>Về trang chính</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* RATING MODAL */}
      <Modal
        visible={showRatingModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowRatingModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Đánh giá tài xế</Text>
            <Text style={styles.modalSubtitle}>{trip.driver?.name}</Text>

            {/* Star rating */}
            <View style={styles.starRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setRatingScore(star)}
                >
                  <Ionicons
                    name={star <= ratingScore ? 'star-sharp' : 'star-outline'}
                    size={36}
                    color={star <= ratingScore ? '#FFB800' : '#ddd'}
                  />
                </TouchableOpacity>
              ))}
            </View>

            {/* Comment */}
            <View style={styles.commentInput}>
              <Text style={styles.inputLabel}>Nhận xét (tùy chọn)</Text>
              <TextInput
                value={ratingComment}
                onChangeText={setRatingComment}
                placeholder="Hãy chia sẻ trải nghiệm của bạn"
                placeholderTextColor="#999"
                multiline
                maxLength={200}
                style={{ fontSize: 13, color: '#333', minHeight: 80 }}
              />
            </View>

            {/* Buttons */}
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setShowRatingModal(false)}
              >
                <Text style={styles.cancelModalBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.submitModalBtn,
                  ratingLoading && { opacity: 0.6 },
                ]}
                onPress={handleSubmitRating}
                disabled={ratingLoading}
              >
                {ratingLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.submitModalBtnText}>Gửi đánh giá</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const PRIMARY_BG = '#CEE3B3';
const LIGHT_BG = '#F8F9F4';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LIGHT_BG },
  header: {
    backgroundColor: PRIMARY_BG,
    paddingTop: 48,
    paddingBottom: 18,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#043915',
  },
  headerSubtitle: {
    marginTop: 4,
    fontSize: 14,
    color: '#355527',
  },
  mapWrapper: { flex: 1, backgroundColor: '#ccc' },
  map: { flex: 1 },
  bottomPanel: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: -2 },
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  driverCard: {
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFD8F',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFF3C0',
  },
  avatarInitial: {
    fontSize: 18,
    fontWeight: '700',
    color: '#043915',
  },
  driverName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  driverPhone: {
    fontSize: 13,
    color: '#555',
    marginTop: 2,
  },
  driverPhoneMuted: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  driverLocationText: {
    fontSize: 11,
    color: '#4C763B',
    marginTop: 2,
    fontWeight: '500',
  },
  driverMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#CEE3B3',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#4C763B',
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4C763B',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  callText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFD8F',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 18,
    marginLeft: 8,
  },
  chatText: {
    color: '#043915',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
  tripInfo: {
    marginTop: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 4,
  },
  addrText: {
    marginLeft: 8,
    fontSize: 13,
    color: '#333',
    flex: 1,
  },
  rateBtn: {
    flexDirection: 'row',
    backgroundColor: '#FFF8DC',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  rateBtnText: {
    color: '#FFA500',
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 8,
  },
  ratedBox: {
    flexDirection: 'row',
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  ratedText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  cancelTripBtn: {
    flexDirection: 'row',
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#D32F2F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTripText: {
    fontSize: 14,
    color: '#D32F2F',
    fontWeight: '600',
    marginLeft: 8,
  },
  backBtn: {
    marginTop: 12,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#4C763B',
  },
  backText: {
    fontSize: 14,
    color: '#4C763B',
    fontWeight: '600',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 30,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
    marginBottom: 16,
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginVertical: 16,
  },
  commentInput: {
    backgroundColor: '#F5F5F5',
    borderRadius: 10,
    padding: 12,
    marginVertical: 16,
  },
  inputLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 6,
    fontWeight: '600',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
    alignItems: 'center',
  },
  cancelModalBtnText: {
    color: '#666',
    fontSize: 14,
    fontWeight: '600',
  },
  submitModalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#4C763B',
    alignItems: 'center',
  },
  submitModalBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});
