// mobile-app/screens/DriverTripDetail.js
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { updateTripStatus, acceptPassenger } from '../services/api';
import { connectSocket, emitEvent, onEvent, offEvent } from '../services/socket';

export default function DriverTripDetail({ route, navigation }) {
  const { trip: initialTrip, token, user } = route.params || {};

  const [trip, setTrip] = useState(initialTrip || null);
  const [loading, setLoading] = useState(false);

  // Vị trí tài xế (dùng để hiển thị marker + gửi cho Rider)
  const [driverCoords, setDriverCoords] = useState(null);

  // ===========================
  // MAP REGION
  // ===========================
  const [region, setRegion] = useState({
    latitude: 16.047079,
    longitude: 108.20623,
    latitudeDelta: 0.04,
    longitudeDelta: 0.04,
  });

  // ===========================
  // HELPER: LẤY TRIP TỪ RESPONSE
  // ===========================
  const getTripFromResponse = (res) => {
    if (!res) return null;
    return res.trip || res.data?.trip || res;
  };

  // ===========================
  // HELPER: GỌI KHÁCH
  // ===========================
  const handleCallRider = () => {
    const phone = trip?.rider?.phone;
    if (!phone) {
      Alert.alert('Thông báo', 'Không có số điện thoại khách.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Lỗi', 'Không thể mở ứng dụng gọi điện.');
    });
  };

  // ===========================
  // HELPER: MỞ CHAT VỚI KHÁCH
  // ===========================
  const handleOpenChat = () => {
    if (!trip?._id || !trip?.rider) {
      Alert.alert('Lỗi', 'Không có thông tin khách để chat.');
      return;
    }
    navigation.navigate('TripChat', {
      user,
      token,
      tripId: trip._id,
      otherUser: trip.rider,
      userRole: 'driver',
    });
  };

  // ===========================
  // HELPER: MỞ NAVIGATION (GOOGLE MAPS / APPLE MAPS)
  // ===========================
  const openNavigation = (coords, label = 'Điểm đến') => {
    if (!coords || !coords.latitude || !coords.longitude) {
      Alert.alert('Lỗi', 'Không có tọa độ hợp lệ để chỉ đường.');
      return;
    }

    const lat = coords.latitude;
    const lng = coords.longitude;

    const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
    const appleMapsUrl = `maps://?daddr=${lat},${lng}`;

    const url = Platform.select({
      ios: appleMapsUrl,
      android: googleMapsUrl,
      default: googleMapsUrl,
    });

    Linking.openURL(url).catch((err) => {
      console.log('❌ Cannot open maps:', err);
      Alert.alert('Lỗi', 'Không mở được ứng dụng bản đồ trên thiết bị.');
    });
  };

  // ===========================
  // EFFECT: KẾT NỐI SOCKET & LẮNG NGHE CANCEL/STATUS
  // ===========================
  useEffect(() => {
    if (!token || !trip?._id) return;

    const socket = connectSocket(token);

    emitEvent('join_trip', { tripId: trip._id });
    console.log('🚕 Driver joined room trip:' + trip._id);

    const handleStatusChanged = (data) => {
      const { tripId: incomingId, status, actor, reason } = data || {};
      if (!incomingId || incomingId !== String(trip._id)) return;

      console.log('⚡ [Driver] trip_status_changed:', data);

      setTrip((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          status: status || prev.status,
        };

        if (reason) {
          updated.cancellationReason = reason;
        }
        if (actor) {
          updated.cancelledBy = actor;
        }

        return updated;
      });

      if (status === 'cancelled') {
        let title = 'Chuyến đã bị huỷ';
        let msg = 'Chuyến này đã bị huỷ.';

        if (actor === 'rider') {
          title = 'Khách đã huỷ chuyến';
          msg =
            reason && reason.trim().length > 0
              ? `Khách đã huỷ chuyến: ${reason}`
              : 'Khách đã huỷ chuyến.';
        } else if (actor === 'driver') {
          msg =
            reason && reason.trim().length > 0
              ? `Bạn đã huỷ chuyến: ${reason}`
              : 'Bạn đã huỷ chuyến này.';
        } else if (reason) {
          msg = `Chuyến đã bị huỷ: ${reason}`;
        }

        Alert.alert(title, msg, [
          {
            text: 'OK',
            onPress: () => {
              // navigation.goBack();
            },
          },
        ]);
      }
    };

    // Lightweight chat notification for driver
    const onChatMessage = (message) => {
      if (!message || message.tripId !== String(trip._id)) return;
      console.log('💬 [Driver] chat message received:', message);
      const myId = user?.id || user?._id;
      if (String(message.senderId) === String(myId)) return; // ignore my own

      Alert.alert(
        `Tin nhắn mới`,
        message.text,
        [
          { text: 'Đóng' },
          { text: 'Mở chat', onPress: () => navigation.navigate('TripChat', { user, token, tripId: trip._id, otherUser: message.senderRole === 'rider' ? trip.rider : null, userRole: 'driver' }) },
        ]
      );
    };

    onEvent('trip_chat_message', onChatMessage);

    onEvent('trip_status_changed', handleStatusChanged);

    return () => {
      offEvent('trip_status_changed', handleStatusChanged);
      emitEvent('leave_trip', { tripId: trip._id });
      console.log('👋 Driver left room trip:' + trip._id);
      offEvent('trip_chat_message', onChatMessage);
    };
  }, [token, trip?._id]);

  // ===========================
  // EFFECT: SET REGION ĐẦU TIÊN
  // ===========================
  useEffect(() => {
    if (!trip) return;

    if (trip.pickupCoords?.latitude && trip.pickupCoords?.longitude) {
      setRegion((prev) => ({
        ...prev,
        latitude: trip.pickupCoords.latitude,
        longitude: trip.pickupCoords.longitude,
      }));
    } else if (trip.dropoffCoords?.latitude && trip.dropoffCoords?.longitude) {
      setRegion((prev) => ({
        ...prev,
        latitude: trip.dropoffCoords.latitude,
        longitude: trip.dropoffCoords.longitude,
      }));
    }
  }, [trip]);

  // ===========================
  // HELPER: CÁC COORDS
  // ===========================
  const pickupCoords =
    trip?.pickupCoords && trip.pickupCoords.latitude
      ? {
          latitude: trip.pickupCoords.latitude,
          longitude: trip.pickupCoords.longitude,
        }
      : null;

  const dropoffCoords =
    trip?.dropoffCoords && trip.dropoffCoords.latitude
      ? {
          latitude: trip.dropoffCoords.latitude,
          longitude: trip.dropoffCoords.longitude,
        }
      : null;

  // Các điểm để vẽ polyline: [driver] -> pickup -> dropoff
  const routeCoords = useMemo(() => {
    const arr = [];
    if (driverCoords?.latitude && driverCoords?.longitude) {
      arr.push(driverCoords);
    }
    if (pickupCoords) {
      arr.push(pickupCoords);
    }
    if (dropoffCoords) {
      arr.push(dropoffCoords);
    }
    return arr;
  }, [driverCoords, pickupCoords, dropoffCoords]);

  // ===========================
  // STATUS LABEL/STYLE
  // ===========================
  const statusInfo = (status) => {
    switch (status) {
      case 'pending':
        return { label: 'Chờ tài xế nhận', color: '#FFA000' };
      case 'accepted':
        return { label: 'Đã nhận chuyến', color: '#1976D2' };
      case 'driver_arrived':
        return { label: 'Đã đến điểm đón', color: '#512DA8' };
      case 'in_progress':
        return { label: 'Đang chở khách', color: '#388E3C' };
      case 'completed':
        return { label: 'Hoàn thành', color: '#388E3C' };
      case 'cancelled':
        return { label: 'Đã huỷ', color: '#D32F2F' };
      default:
        return { label: status || 'Không xác định', color: '#757575' };
    }
  };

  const currentStatusInfo = statusInfo(trip?.status);

  const serviceLabel = () => {
    switch (trip?.serviceType) {
      case 'bike':
        return 'Xe máy';
      case 'car':
        return 'Ô tô';
      case 'express':
        return 'Giao hàng';
      default:
        return trip?.serviceType || 'N/A';
    }
  };

  const pickupAddress =
    typeof trip?.pickupLocation === 'string'
      ? trip.pickupLocation
      : trip?.pickupLocation?.address || 'Điểm đón';

  const dropoffAddress =
    typeof trip?.dropoffLocation === 'string'
      ? trip.dropoffLocation
      : trip?.dropoffLocation?.address || 'Điểm đến';

  // ===========================
  // HANDLER: CẬP NHẬT TRẠNG THÁI
  // ===========================
  const handleUpdateStatus = async (nextStatus) => {
    if (!trip) return;
    try {
      setLoading(true);
      const res = await updateTripStatus(trip._id, nextStatus, token);
      const updatedTrip = getTripFromResponse(res);
      if (updatedTrip) {
        setTrip(updatedTrip);
      }
      let msg = 'Đã cập nhật trạng thái.';

      if (nextStatus === 'driver_arrived') {
        msg = 'Đã đánh dấu: bạn đã đến điểm đón.';
      } else if (nextStatus === 'in_progress') {
        msg = 'Đã bắt đầu chuyến đi.';
      } else if (nextStatus === 'completed') {
        msg = 'Chuyến đi đã hoàn thành.';
      } else if (nextStatus === 'cancelled') {
        msg = 'Bạn đã huỷ chuyến.';
      }

      Alert.alert('Thành công', msg);
    } catch (err) {
      console.error('Update status error:', err);
      Alert.alert('Lỗi', err.message || 'Không thể cập nhật trạng thái');
    } finally {
      setLoading(false);
    }
  };

  const confirmCancelByDriver = () => {
    Alert.alert(
      'Huỷ chuyến',
      'Bạn chắc chắn muốn huỷ chuyến này?',
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'Huỷ chuyến',
          style: 'destructive',
          onPress: () => handleUpdateStatus('cancelled'),
        },
      ],
      { cancelable: true }
    );
  };

  // ===========================
  // HANDLER: CẬP NHẬT VỊ TRÍ TÀI XẾ (THỦ CÔNG)
  // ===========================
  const handleUpdateDriverLocation = () => {
    if (!trip?._id) return;

    // Lấy vị trí từ region hiện tại của map
    const coords = {
      latitude: region.latitude,
      longitude: region.longitude,
    };

    setDriverCoords(coords);

    // Gửi lên server cho Rider thấy realtime
    emitEvent('driver_location_update', {
      tripId: trip._id,
      coords,
    });

    Alert.alert(
      'Đã cập nhật vị trí',
      'Vị trí hiện tại của bạn đã được gửi cho khách.'
    );
  };

  // ===========================
  // CHẤP NHẬN HÀNH KHÁCH (TÀI XẾ)
  // ===========================
  const handleAcceptPassenger = async (pass) => {
    if (!trip || !trip._id) return;
    try {
      setLoading(true);
      const res = await acceptPassenger(trip._id, pass._id, token);
      const updated = res.trip || res.data?.trip || res;
      setTrip(updated);
      Alert.alert('Đã chấp nhận', 'Hành khách đã được chấp nhận vào chuyến');
    } catch (err) {
      console.error('Accept passenger error:', err);
      Alert.alert('Lỗi', err.message || 'Không thể chấp nhận hành khách');
    } finally {
      setLoading(false);
    }
  };

  // ===========================
  // RENDER CÁC NÚT HÀNH ĐỘNG
  // ===========================
  const renderActionButtons = () => {
    if (!trip) return null;

    if (trip.status === 'completed' || trip.status === 'cancelled') {
      return (
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backBtnText}>Quay lại danh sách</Text>
        </TouchableOpacity>
      );
    }

    const buttons = [];

    // Nút chỉ đường
    if (pickupCoords && ['accepted', 'driver_arrived'].includes(trip.status)) {
      buttons.push(
        <TouchableOpacity
          key="nav_pickup"
          style={styles.navBtn}
          onPress={() => openNavigation(pickupCoords, 'Điểm đón')}
        >
          <Ionicons name="navigate-outline" size={18} color="#043915" />
          <Text style={styles.navBtnText}>Chỉ đường đến điểm đón</Text>
        </TouchableOpacity>
      );
    }

    if (dropoffCoords && ['in_progress'].includes(trip.status)) {
      buttons.push(
        <TouchableOpacity
          key="nav_dropoff"
          style={styles.navBtn}
          onPress={() => openNavigation(dropoffCoords, 'Điểm đến')}
        >
          <Ionicons name="flag-outline" size={18} color="#043915" />
          <Text style={styles.navBtnText}>Chỉ đường đến điểm đến</Text>
        </TouchableOpacity>
      );
    }

    // 👉 Nút cập nhật vị trí tài xế cho Rider
    buttons.push(
      <TouchableOpacity
        key="update_location"
        style={styles.navBtn2}
        onPress={handleUpdateDriverLocation}
      >
        <Ionicons name="locate-outline" size={18} color="#043915" />
        <Text style={styles.navBtnText2}>Cập nhật vị trí cho khách</Text>
      </TouchableOpacity>
    );

    // Nút workflow trạng thái
    if (trip.status === 'accepted') {
      buttons.push(
        <TouchableOpacity
          key="arrived"
          style={styles.primaryBtn}
          onPress={() => handleUpdateStatus('driver_arrived')}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="location-outline" size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>Đã đến điểm đón</Text>
            </>
          )}
        </TouchableOpacity>
      );
    }

    if (trip.status === 'driver_arrived') {
      buttons.push(
        <TouchableOpacity
          key="start"
          style={styles.primaryBtn}
          onPress={() => handleUpdateStatus('in_progress')}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="navigate-outline" size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>Bắt đầu chuyến</Text>
            </>
          )}
        </TouchableOpacity>
      );
    }

    if (trip.status === 'in_progress') {
      buttons.push(
        <TouchableOpacity
          key="complete"
          style={styles.primaryBtn}
          onPress={() => handleUpdateStatus('completed')}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark-done-outline" size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>Hoàn thành chuyến</Text>
            </>
          )}
        </TouchableOpacity>
      );
    }

    if (['accepted', 'driver_arrived', 'in_progress'].includes(trip.status)) {
      buttons.push(
        <TouchableOpacity
          key="cancel"
          style={styles.cancelBtn}
          onPress={confirmCancelByDriver}
          disabled={loading}
        >
          <MaterialIcons name="cancel" size={18} color="#D32F2F" />
          <Text style={styles.cancelBtnText}>Huỷ chuyến</Text>
        </TouchableOpacity>
      );
    }

    if (buttons.length === 0) return null;

    return <View style={styles.actionsContainer}>{buttons}</View>;
  };

  // ===========================
  // UI TRẠNG THÁI HUỶ + LÝ DO
  // ===========================
  const renderCancellationInfo = () => {
    if (!trip || trip.status !== 'cancelled') return null;

    const actor = trip.cancelledBy;
    const reason = trip.cancellationReason;

    let actorLabel = 'Hệ thống';
    if (actor === 'rider') actorLabel = 'Khách hàng';
    else if (actor === 'driver') actorLabel = 'Tài xế';

    return (
      <View style={styles.cancelInfoBox}>
        <Text style={styles.cancelInfoTitle}>Thông tin huỷ chuyến</Text>
        <Text style={styles.cancelInfoText}>Người huỷ: {actorLabel}</Text>
        {reason ? (
          <Text style={styles.cancelInfoText}>Lý do: {reason}</Text>
        ) : (
          <Text style={styles.cancelInfoText}>Lý do: Không rõ</Text>
        )}
      </View>
    );
  };

  // ===========================
  // RENDER
  // ===========================
  if (!trip) {
    return (
      <View style={styles.center}>
        <Text>Không tìm thấy thông tin chuyến.</Text>
      </View>
    );
  }

  const riderName = trip.rider?.name || 'Khách hàng';
  const riderPhone = trip.rider?.phone || '';
  const distanceLabel =
    trip.distanceKm != null ? `${trip.distanceKm.toFixed(2)} km` : 'N/A';
  const priceLabel =
    trip.priceEstimate != null
      ? `${trip.priceEstimate.toLocaleString('vi-VN')} đ`
      : 'N/A';

  return (
    <View style={styles.root}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={26} color="#043915" />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.headerTitle}>Chi tiết chuyến</Text>
          <View style={styles.statusBadge}>
            <Text
              style={[
                styles.statusText,
                { color: currentStatusInfo.color },
              ]}
            >
              {currentStatusInfo.label}
            </Text>
          </View>
        </View>

        {/* DANH SÁCH HÀNH KHÁCH (XE GHÉP) */}
        {trip.isPool && (
          <View style={{ marginTop: 12 }}>
            <Text style={[styles.rowLabel, { marginBottom: 8 }]}>Hành khách ({trip.passengers?.length || 0})</Text>
            {trip.passengers?.map((p) => (
              <View style={styles.passengerRow} key={p._id}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600' }}>{p.user.name}</Text>
                  <Text style={{ color: '#666' }}>{p.status}</Text>
                </View>
                {p.status === 'pending' && (
                  <TouchableOpacity onPress={() => handleAcceptPassenger(p)} style={styles.acceptPassengerBtn}>
                    <Text style={{ color: '#fff', fontWeight: '700' }}>Chấp nhận</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* MAP */}
      <View style={styles.mapWrapper}>
        <MapView
          style={styles.map}
          region={region}
          onRegionChangeComplete={setRegion}
        >
          {pickupCoords && (
            <Marker
              coordinate={pickupCoords}
              title="Điểm đón"
              pinColor="green"
              description={pickupAddress}
            />
          )}

          {dropoffCoords && (
            <Marker
              coordinate={dropoffCoords}
              title="Điểm đến"
              pinColor="red"
              description={dropoffAddress}
            />
          )}

          {driverCoords && (
            <Marker coordinate={driverCoords} title="Bạn (tài xế)">
              <View style={styles.driverMarker}>
                <MaterialIcons name="two-wheeler" size={22} color="#043915" />
              </View>
            </Marker>
          )}

          {routeCoords.length >= 2 && (
            <Polyline
              coordinates={routeCoords}
              strokeWidth={4}
              strokeColor="#4C763B"
            />
          )}
        </MapView>
      </View>

      {/* CONTENT */}
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* THÔNG TIN KHÁCH */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Khách hàng</Text>
          <View style={styles.riderRow}>
            <View style={styles.riderAvatar}>
              <Text style={styles.riderAvatarText}>
                {riderName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.riderName}>{riderName}</Text>
              {riderPhone ? (
                <Text style={styles.riderPhone}>📞 {riderPhone}</Text>
              ) : null}
            </View>
          </View>

          {/* 📞 CALL & CHAT BUTTONS */}
          <View style={styles.actionButtonsRow}>
            <TouchableOpacity style={styles.callBtn} onPress={handleCallRider}>
              <Ionicons name="call-outline" size={18} color="#fff" />
              <Text style={styles.callBtnText}>Gọi</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.chatBtn} onPress={handleOpenChat}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={18}
                color="#043915"
              />
              <Text style={styles.chatBtnText}>Nhắn tin</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* THÔNG TIN CHUYẾN */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Thông tin chuyến</Text>

          <View style={styles.row}>
            <Ionicons name="location-outline" size={18} color="#4C763B" />
            <View style={styles.rowTextBox}>
              <Text style={styles.rowLabel}>Điểm đón</Text>
              <Text style={styles.rowValue}>{pickupAddress}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Ionicons name="flag-outline" size={18} color="#4C763B" />
            <View style={styles.rowTextBox}>
              <Text style={styles.rowLabel}>Điểm đến</Text>
              <Text style={styles.rowValue}>{dropoffAddress}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <MaterialIcons
              name="directions-bike"
              size={18}
              color="#4C763B"
            />
            <View style={styles.rowTextBox}>
              <Text style={styles.rowLabel}>Dịch vụ</Text>
              <Text style={styles.rowValue}>{serviceLabel()}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Ionicons
              name="swap-vertical-outline"
              size={18}
              color="#4C763B"
            />
            <View style={styles.rowTextBox}>
              <Text style={styles.rowLabel}>Quãng đường</Text>
              <Text style={styles.rowValue}>{distanceLabel}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Ionicons name="cash-outline" size={18} color="#4C763B" />
            <View style={styles.rowTextBox}>
              <Text style={styles.rowLabel}>Giá ước tính</Text>
              <Text style={[styles.rowValue, { fontWeight: '700' }]}>
                {priceLabel}
              </Text>
            </View>
          </View>

          {trip.note ? (
            <View style={styles.row}>
              <Ionicons
                name="document-text-outline"
                size={18}
                color="#4C763B"
              />
              <View style={styles.rowTextBox}>
                <Text style={styles.rowLabel}>Ghi chú</Text>
                <Text style={styles.rowValue}>{trip.note}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* THÔNG TIN HUỶ CHUYẾN */}
        {renderCancellationInfo()}

        {/* BUTTONS */}
        {renderActionButtons()}

        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  );
}

/* ===========================
   STYLES
   =========================== */
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8F9F4',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 12,
    paddingHorizontal: 16,
    backgroundColor: '#CEE3B3',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#043915',
  },
  statusBadge: {
    marginTop: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#E8F0E0',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  passengerRow: {
    backgroundColor: '#fff',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#eee',
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  acceptPassengerBtn: {
    backgroundColor: '#43A047',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  mapWrapper: {
    height: 260,
    margin: 12,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#ddd',
  },
  map: {
    flex: 1,
  },
  driverMarker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFD8F',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#043915',
  },
  content: {
    flex: 1,
    paddingHorizontal: 12,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#333',
    marginBottom: 10,
  },
  riderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  riderAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#4C763B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  riderAvatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  riderName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  riderPhone: {
    marginTop: 2,
    fontSize: 13,
    color: '#555',
  },

  /* 📞 CALL & CHAT BUTTONS */
  actionButtonsRow: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 8,
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    backgroundColor: '#4C763B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    justifyContent: 'center',
  },
  callBtnText: {
    color: '#fff',
    marginLeft: 6,
    fontSize: 13,
    fontWeight: '600',
  },
  chatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    backgroundColor: '#FFFD8F',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    justifyContent: 'center',
  },
  chatBtnText: {
    color: '#043915',
    marginLeft: 6,
    fontSize: 13,
    fontWeight: '600',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
  },
  rowTextBox: {
    marginLeft: 8,
    flex: 1,
  },
  rowLabel: {
    fontSize: 11,
    color: '#777',
  },
  rowValue: {
    fontSize: 13,
    color: '#333',
    marginTop: 2,
  },
  actionsContainer: {
    marginTop: 8,
    marginBottom: 4,
  },

  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFD8F',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E0D26B',
  },
  navBtnText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '600',
    color: '#043915',
  },

  // Nút cập nhật vị trí cho khách
  navBtn2: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#90CAF9',
  },
  navBtnText2: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '600',
    color: '#043915',
  },

  primaryBtn: {
    flexDirection: 'row',
    backgroundColor: '#4C763B',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  primaryBtnText: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },

  cancelBtn: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D32F2F',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  cancelBtnText: {
    marginLeft: 8,
    fontSize: 15,
    fontWeight: '700',
    color: '#D32F2F',
  },

  backBtn: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#4C763B',
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4C763B',
  },

  cancelInfoBox: {
    marginTop: 4,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FFEBEE',
  },
  cancelInfoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#C62828',
    marginBottom: 4,
  },
  cancelInfoText: {
    fontSize: 12,
    color: '#C62828',
    marginTop: 2,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
