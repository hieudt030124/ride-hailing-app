// mobile-app/screens/DriverHome.js (FIXED)
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { getAvailableTrips, acceptTrip } from '../services/api';
import { connectSocket } from '../services/socket';

export default function DriverHome({ route, navigation }) {
  const { user, token } = route.params || {};
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [trips, setTrips] = useState([]);

  /**
   * Load danh sách chuyến đang chờ
   */
  const loadTrips = async () => {
    try {
      setLoading(true);
      console.log('📍 Loading available trips...');
      const res = await getAvailableTrips(token);
      console.log('✅ Trips loaded:', res.trips?.length || 0);
      setTrips(res.trips || []);
    } catch (err) {
      console.error('❌ Load trips error:', err.message);
      Alert.alert('Lỗi', err.message || 'Không thể tải danh sách chuyến');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Tự động load lại danh sách mỗi 10 giây
   */
  useEffect(() => {
    loadTrips();
    const interval = setInterval(loadTrips, 10000);
    // Connect socket and listen to pool join events to refresh list
    const socket = connectSocket(token);
    const onNewPoolJoin = (payload) => {
      console.log('⚡ new_pool_join_request', payload);
      loadTrips();
    };
    const onTripCancelled = (payload) => {
      console.log('⚡ trip_cancelled', payload);
      loadTrips();
    };

    const onTripUpdated = (payload) => {
      console.log('⚡ trip_updated (available list)');
      loadTrips();
    };
    socket.on('new_pool_join_request', onNewPoolJoin);
    socket.on('trip_cancelled', onTripCancelled);
    socket.on('trip_updated', onTripUpdated);
    return () => {
      clearInterval(interval);
      if (socket) {
        socket.off('new_pool_join_request', onNewPoolJoin);
        socket.off('trip_cancelled', onTripCancelled);
        socket.off('trip_updated', onTripUpdated);
      }
    };
  }, [token]);

  /**
   * Pull-to-refresh handler
   */
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadTrips();
    setRefreshing(false);
  }, []);

  /**
   * Tài xế nhận chuyến
   */
  const handleAccept = async (trip) => {
    try {
      console.log(`🚗 Accepting trip: ${trip._id}`);
      const res = await acceptTrip(trip._id, token);
      console.log('✅ Trip accepted:', res.trip);

      // Xóa chuyến khỏi danh sách (đã nhận)
      setTrips((prev) => prev.filter((t) => t._id !== trip._id));

      // Điều hướng sang chi tiết chuyến
      navigation.navigate('DriverTripDetail', {
        trip: res.trip,
        token,
        user,
      });

      Alert.alert('Thành công', 'Bạn đã nhận chuyến này.');
    } catch (err) {
      console.error('❌ Accept trip error:', err.message);
      Alert.alert('Lỗi', err.message || 'Không thể nhận chuyến này.');
    }
  };

  /**
   * Render trip card
   */
  const renderTripCard = (trip) => {
    const riderName = trip.rider?.name || 'Khách';
    const riderPhone = trip.rider?.phone || 'N/A';
    const pickupAddress = typeof trip.pickupLocation === 'string'
      ? trip.pickupLocation
      : trip.pickupLocation?.address || 'Không xác định';
    const dropoffAddress = typeof trip.dropoffLocation === 'string'
      ? trip.dropoffLocation
      : trip.dropoffLocation?.address || 'Không xác định';

    let serviceLabel = 'Xe máy';
    if (trip.serviceType === 'car') serviceLabel = 'Ô tô';
    if (trip.serviceType === 'express') serviceLabel = 'Giao hàng';
    if (trip.serviceType === 'premium') serviceLabel = 'Premium';

    const priceDisplay = trip.priceEstimate
      ? trip.priceEstimate.toLocaleString('vi-VN')
      : '0';

    return (
      <View key={trip._id} style={styles.card}>
        {/* Card Header */}
        <View style={styles.cardHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <MaterialIcons name="person-pin-circle" size={20} color="#043915" />
            <Text style={styles.riderName}>{riderName}</Text>
          </View>
          <View style={styles.serviceBadge}>
            <Text style={styles.serviceLabel}>{serviceLabel}</Text>
          </View>
        </View>

        {/* Pickup Location */}
        <View style={styles.row}>
          <Ionicons name="location-outline" size={16} color="#4C763B" />
          <Text style={styles.locationText} numberOfLines={2}>{pickupAddress}</Text>
        </View>

        {/* Dropoff Location */}
        <View style={styles.row}>
          <Ionicons name="flag-outline" size={16} color="#4C763B" />
          <Text style={styles.locationText} numberOfLines={2}>{dropoffAddress}</Text>
        </View>

        {/* Note */}
        {trip.note ? (
          <View style={styles.row}>
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={16}
              color="#999"
            />
            <Text style={styles.noteText} numberOfLines={2}>
              {trip.note}
            </Text>
          </View>
        ) : null}

        {/* Distance */}
        {trip.distanceKm ? (
          <View style={styles.row}>
            <Ionicons name="swap-vertical-outline" size={16} color="#4C763B" />
            <Text style={styles.locationText}>{trip.distanceKm} km</Text>
          </View>
        ) : null}

        {/* Footer Row: Phone + Price */}
        <View style={styles.footerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="call-outline" size={16} color="#555" />
            <Text style={styles.phoneText}>{riderPhone}</Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="cash-outline" size={18} color="#388E3C" />
            <Text style={styles.priceText}>{priceDisplay} đ</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.buttonRow}>
          {/* View Details */}
          <TouchableOpacity
            style={styles.detailBtn}
            onPress={() =>
              navigation.navigate('DriverTripDetail', {
                trip,
                token,
                user,
              })
            }
          >
            <Ionicons
              name="information-circle-outline"
              size={18}
              color="#043915"
            />
            <Text style={styles.detailText}>Xem chi tiết</Text>
          </TouchableOpacity>

          {/* Accept Trip */}
          <TouchableOpacity
            style={styles.acceptBtn}
            onPress={() => handleAccept(trip)}
          >
            <MaterialIcons
              name="check-circle-outline"
              size={20}
              color="#fff"
            />
            <Text style={styles.acceptText}>Nhận chuyến</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Text style={styles.headerTitle}>Chuyến xe đang chờ</Text>
          <TouchableOpacity
            style={styles.myTripsBtn}
            onPress={() => navigation.navigate('DriverMyTrips', { user, token })}
          >
            <Ionicons name="list-outline" size={18} color="#043915" />
            <Text style={styles.myTripsText}>Chuyến của tôi</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.headerSubtitle}>
          Xin chào, {user?.name || 'Tài xế'} 👋
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Summary Row */}
        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>
            {loading
              ? 'Đang tải danh sách chuyến...'
              : `Có ${trips.length} chuyến đang chờ`}
          </Text>
          <TouchableOpacity style={styles.refreshBtn} onPress={loadTrips} disabled={loading}>
            {loading ? (
              <ActivityIndicator size="small" color="#043915" />
            ) : (
              <>
                <Ionicons name="refresh" size={18} color="#043915" />
                <Text style={styles.refreshText}>Làm mới</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Empty State */}
        {trips.length === 0 && !loading ? (
          <View style={styles.emptyBox}>
            <Ionicons name="car-outline" size={40} color="#B0BEC5" />
            <Text style={styles.emptyText}>
              Hiện chưa có chuyến nào đang chờ. Kéo xuống để tải lại.
            </Text>
          </View>
        ) : (
          trips.map(renderTripCard)
        )}
      </ScrollView>
    </View>
  );
}

const PRIMARY_BG = '#CEE3B3';
const LIGHT_BG = '#F8F9F4';

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: LIGHT_BG,
  },
  header: {
    backgroundColor: PRIMARY_BG,
    paddingTop: 48,
    paddingBottom: 18,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#043915',
  },
  myTripsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFD8F',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  myTripsText: {
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '600',
    color: '#043915',
  },
  headerSubtitle: {
    marginTop: 4,
    fontSize: 14,
    color: '#355527',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  refreshText: {
    marginLeft: 4,
    fontSize: 12,
    color: '#043915',
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  riderName: {
    marginLeft: 6,
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  serviceBadge: {
    backgroundColor: '#FFFD8F',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  serviceLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#043915',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
  },
  locationText: {
    marginLeft: 8,
    fontSize: 13,
    color: '#333',
    flex: 1,
  },
  noteText: {
    marginLeft: 8,
    fontSize: 12,
    color: '#757575',
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  phoneText: {
    marginLeft: 6,
    fontSize: 13,
    color: '#555',
  },
  priceText: {
    marginLeft: 6,
    fontSize: 15,
    fontWeight: '700',
    color: '#388E3C',
  },
  buttonRow: {
    flexDirection: 'row',
    marginTop: 10,
  },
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
  detailText: {
    marginLeft: 6,
    fontSize: 13,
    fontWeight: '600',
    color: '#043915',
  },
  acceptBtn: {
    flex: 1,
    marginLeft: 8,
    backgroundColor: '#4C763B',
    borderRadius: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  acceptText: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
  emptyBox: {
    marginTop: 40,
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 12,
    fontSize: 14,
    color: '#78909C',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});