// mobile-app/screens/RiderMyTrips.js
import React, { useEffect, useState, useCallback } from 'react';
import { useIsFocused } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { getRiderTrips, cancelTrip } from '../services/api';
import { connectSocket } from '../services/socket';

export default function RiderMyTrips({ route, navigation }) {
  const { user, token } = route.params || {};
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [trips, setTrips] = useState([]);
  const isFocused = useIsFocused();

  const loadTrips = async () => {
    try {
      setLoading(true);
      const res = await getRiderTrips(token);
      setTrips(res.trips || []);
    } catch (err) {
      console.log('Get rider trips error:', err.message);
      Alert.alert('Lỗi', err.message || 'Không thể tải danh sách chuyến của bạn.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Reload when screen mounts or gains focus (covers returns after cancel)
    if (token && isFocused) {
      loadTrips();
    }
  }, [token, isFocused]);

  useEffect(() => {
    if (!token) return;
    const socket = connectSocket(token);

    const onTripUpdated = (payload) => {
      if (!payload || !payload.trip) return;
      // If one of our trips changed, reload
      const trip = payload.trip;
      const myId = trip.rider || trip.rider?._id;
      if (String(myId) === String(route.params?.user?.id || route.params?.user?._id)) {
        loadTrips();
      }
    };

    const onTripCancelled = (payload) => {
      if (!payload || !payload.tripId) return;
      loadTrips();
    };

    socket.on('trip_updated', onTripUpdated);
    socket.on('trip_cancelled', onTripCancelled);

    return () => {
      socket.off('trip_updated', onTripUpdated);
      socket.off('trip_cancelled', onTripCancelled);
    };
  }, [token]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadTrips();
    setRefreshing(false);
  }, []);

  const activeTrip = trips.find((t) =>
    ['pending', 'accepted', 'driver_arrived', 'in_progress', 'on_going'].includes(t.status)
  );
  const historyTrips = trips.filter((t) => ['completed', 'cancelled'].includes(t.status));

  const handleCancelActive = () => {
    if (!activeTrip) return;

    Alert.alert(
      'Huỷ chuyến',
      'Bạn có chắc muốn huỷ chuyến này không?',
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'Huỷ chuyến',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelTrip(activeTrip._id, 'Khách huỷ', token);
              Alert.alert('Thành công', 'Đã huỷ chuyến.');
              loadTrips();
            } catch (err) {
              console.log('Cancel trip error:', err.message);
              Alert.alert('Lỗi', err.message || 'Không thể huỷ chuyến.');
            }
          },
        },
      ]
    );
  };

  const renderStatusBadge = (status) => {
    let label = '';
    let bg = '#E0E0E0';
    let color = '#424242';

    if (status === 'pending') {
      label = 'Đang chờ';
      bg = '#FFF3E0';
      color = '#EF6C00';
    } else if (status === 'accepted') {
      label = 'Đã nhận';
      bg = '#E3F2FD';
      color = '#1565C0';
    } else if (status === 'on_going' || status === 'in_progress') {
      label = 'Đang đi';
      bg = '#E8F5E9';
      color = '#2E7D32';
    } else if (status === 'completed') {
      label = 'Hoàn thành';
      bg = '#E8F5E9';
      color = '#2E7D32';
    } else if (status === 'cancelled') {
      label = 'Đã huỷ';
      bg = '#FFEBEE';
      color = '#C62828';
    }

    return (
      <View style={[styles.statusBadge, { backgroundColor: bg }]}>
        <Text style={[styles.statusBadgeText, { color }]}>{label}</Text>
      </View>
    );
  };

  const renderHistoryCard = (trip) => {
    const driverName = trip.driver?.name || 'Chưa có tài xế';
    const created = new Date(trip.createdAt);
    const pickupAddress = trip.pickupLocation?.address || trip.pickupLocation || 'Không xác định';
    const dropoffAddress = trip.dropoffLocation?.address || trip.dropoffLocation || 'Không xác định';

    return (
      <TouchableOpacity
        key={trip._id}
        style={styles.historyCard}
        onPress={() =>
          navigation.navigate('RiderTripTracking', { tripId: trip._id, token, user, initialTrip: trip })
        }
      >
        <View style={styles.historyTopRow}>
          <Text style={styles.historyTitle}>{driverName}</Text>
          {renderStatusBadge(trip.status)}
        </View>

        <View style={styles.row}>
          <Ionicons name="location-outline" size={14} color="#4C763B" />
          <Text style={styles.smallText} numberOfLines={1}>
            {pickupAddress}
          </Text>
        </View>
        <View style={styles.row}>
          <Ionicons name="flag-outline" size={14} color="#4C763B" />
          <Text style={styles.smallText} numberOfLines={1}>
            {dropoffAddress}
          </Text>
        </View>

        <View style={styles.historyBottomRow}>
          <Text style={styles.dateText}>{created.toLocaleString('vi-VN')}</Text>
          <Text style={styles.priceText}>{(trip.price || trip.priceEstimate || 0).toLocaleString('vi-VN')} đ</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Chuyến của tôi</Text>
        <Text style={styles.headerSubtitle}>Hành khách: {user?.name || 'Bạn'}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Text style={styles.sectionTitle}>Chuyến đang chạy / đang chờ</Text>

        {activeTrip ? (
          <View style={styles.activeCard}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <MaterialIcons name="person-pin-circle" size={20} color="#043915" />
                <Text style={styles.activeRiderName}>{activeTrip.driver?.name || 'Chưa có tài xế'}</Text>
              </View>
              {renderStatusBadge(activeTrip.status)}
            </View>

            <View style={styles.row}>
              <Ionicons name="location-outline" size={16} color="#4C763B" />
              <Text style={styles.locationText}>{activeTrip.pickupLocation?.address || activeTrip.pickupLocation || 'Không xác định'}</Text>
            </View>
            <View style={styles.row}>
              <Ionicons name="flag-outline" size={16} color="#4C763B" />
              <Text style={styles.locationText}>{activeTrip.dropoffLocation?.address || activeTrip.dropoffLocation || 'Không xác định'}</Text>
            </View>

            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="cash-outline" size={18} color="#388E3C" />
                <Text style={styles.priceText}>{(activeTrip.price || activeTrip.priceEstimate || 0).toLocaleString('vi-VN')} đ</Text>
              </View>
            </View>

            <View style={styles.activeButtonRow}>
              <TouchableOpacity
                style={styles.detailBtn}
                onPress={() => navigation.navigate('RiderTripTracking', { tripId: activeTrip._id, token, user, initialTrip: activeTrip })}
              >
                <Ionicons name="information-circle-outline" size={18} color="#043915" />
                <Text style={styles.detailText}>Xem chi tiết</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelActive}>
                <Ionicons name="close-circle-outline" size={18} color="#fff" />
                <Text style={styles.cancelText}>Huỷ chuyến</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <Text style={styles.noActiveText}>Bạn không có chuyến nào đang chạy.</Text>
        )}

        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Lịch sử chuyến</Text>

        {historyTrips.length === 0 ? (
          <Text style={styles.noActiveText}>Chưa có lịch sử chuyến nào.</Text>
        ) : (
          historyTrips.map(renderHistoryCard)
        )}
      </ScrollView>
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
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#043915' },
  headerSubtitle: { marginTop: 4, fontSize: 14, color: '#355527' },
  scrollContent: { padding: 16, paddingBottom: 32 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8, color: '#333' },
  activeCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 4,
  },
  activeRiderName: { marginLeft: 4, fontSize: 15, fontWeight: '600' },
  locationText: { marginLeft: 6, fontSize: 13, color: '#333', flex: 1 },
  priceText: { marginLeft: 4, fontSize: 15, fontWeight: '700', color: '#388E3C' },
  statusBadge: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: '600' },
  activeButtonRow: { flexDirection: 'row', marginTop: 10 },
  detailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#B0BEC5',
    backgroundColor: '#fff',
  },
  detailText: { marginLeft: 4, fontSize: 13, fontWeight: '600', color: '#043915' },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    backgroundColor: '#C62828',
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  cancelText: { marginLeft: 4, fontSize: 13, fontWeight: '700', color: '#fff' },
  noActiveText: { fontSize: 13, color: '#78909C', marginBottom: 8 },
  historyCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    marginBottom: 10,
  },
  historyTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  historyTitle: { fontSize: 14, fontWeight: '600', color: '#333' },
  smallText: { marginLeft: 4, fontSize: 12, color: '#555', flex: 1 },
  historyBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  dateText: { fontSize: 12, color: '#78909C' },
});
