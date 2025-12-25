// mobile-app/screens/BookRideScreen.js (UPDATED & INTEGRATED)
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  ActivityIndicator,
  Switch,
  FlatList,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { createTrip, searchPoolTrips, joinPoolTrip } from '../services/api';

export default function BookRideScreen({ route, navigation }) {
  const {
    user,
    token,
    defaultServiceType,
    pickupLocation: pickupParam,
    dropoffLocation: dropoffParam,
  } = route.params || {};

  /* ===========================
     STATE MANAGEMENT
     =========================== */

  // Location & Coordinates
  const [pickupLocation, setPickupLocation] = useState(
    pickupParam?.address || ''
  );
  const [dropoffLocation, setDropoffLocation] = useState(
    dropoffParam?.address || ''
  );
  const [pickupCoords, setPickupCoords] = useState(pickupParam?.coords || null);
  const [dropoffCoords, setDropoffCoords] = useState(
    dropoffParam?.coords || null
  );

  // Trip Details
  const [note, setNote] = useState('');
  const [serviceType, setServiceType] = useState(defaultServiceType || 'bike');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [loading, setLoading] = useState(false);

  // Package Info (for express service)
  const [packageDescription, setPackageDescription] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [showPackageInfo, setShowPackageInfo] = useState(false);

  // Carpool (xe ghép)
  const [isPool, setIsPool] = useState(false);
  const [maxPassengers, setMaxPassengers] = useState(2);
  // Pool search specific
  const [isPoolSearch, setIsPoolSearch] = useState(false);
  const [waitMinutes, setWaitMinutes] = useState(5);
  const [poolResults, setPoolResults] = useState([]);
  const [searchingPool, setSearchingPool] = useState(false);

  // Calculated Data
  const [distanceKm, setDistanceKm] = useState(null);
  const [priceEstimate, setPriceEstimate] = useState(null);

  /* ===========================
     UTILITY FUNCTIONS
     =========================== */

  /**
   * Haversine Formula - Calculate distance between 2 coordinates
   */
  const calculateDistance = (coord1, coord2) => {
    if (!coord1 || !coord2) return null;

    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371; // Earth radius in km

    const dLat = toRad(coord2.latitude - coord1.latitude);
    const dLon = toRad(coord2.longitude - coord1.longitude);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(coord1.latitude)) *
        Math.cos(toRad(coord2.latitude)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    return parseFloat(distance.toFixed(2));
  };

  /**
   * Calculate price based on service type and distance
   * Aligned with backend pricing
   */
  const calculatePrice = (type, km) => {
    if (!km || Number.isNaN(km) || km <= 0) return 0;

    // Pricing structure (must match backend)
    const pricing = {
      bike: { baseFare: 5000, perKm: 10000 },
      car: { baseFare: 10000, perKm: 15000 },
      express: { baseFare: 8000, perKm: 12000 },
    };

    const rates = pricing[type] || pricing.bike;
    const rawPrice = rates.baseFare + km * rates.perKm;

    // Round to 1000đ
    const roundedPrice = Math.round(rawPrice / 1000) * 1000;

    return roundedPrice;
  };

  /**
   * Format price to VND locale
   */
  const formatPrice = (value) => {
    if (!value || value <= 0) return '0';
    try {
      return value.toLocaleString('vi-VN');
    } catch (e) {
      return String(value);
    }
  };

  /**
   * Validate phone number (10-11 digits)
   */
  const isValidPhone = (phone) => {
    if (!phone) return false;
    const phoneRegex = /^[0-9]{10,11}$/;
    return phoneRegex.test(phone.replace(/\D/g, ''));
  };

  /* ===========================
     EFFECTS
     =========================== */

  /**
   * Recalculate distance and price when coordinates or service type changes
   */
  useEffect(() => {
    const distance = calculateDistance(pickupCoords, dropoffCoords);
    if (distance) {
      setDistanceKm(distance);
      const price = calculatePrice(serviceType, distance);
      setPriceEstimate(price);
    } else {
      setDistanceKm(null);
      setPriceEstimate(null);
    }
  }, [pickupCoords, dropoffCoords, serviceType]);

  /**
   * Update location and coordinates when returning from LocationPicker
   */
  useEffect(() => {
    if (pickupParam) {
      setPickupLocation(pickupParam.address || '');
      setPickupCoords(pickupParam.coords || null);
    }
    if (dropoffParam) {
      setDropoffLocation(dropoffParam.address || '');
      setDropoffCoords(dropoffParam.coords || null);
    }
  }, [pickupParam, dropoffParam]);

  /**
   * Show/hide package info form based on service type
   */
  useEffect(() => {
    setShowPackageInfo(serviceType === 'express');
    if (serviceType !== 'express') {
      setPackageDescription('');
      setReceiverName('');
      setReceiverPhone('');
    }
  }, [serviceType]);

  /* ===========================
     HANDLERS
     =========================== */

  /**
   * Open LocationPicker screen
   */
  const openLocationPicker = (mode) => {
    navigation.navigate('LocationPicker', {
      user,
      token,
      mode,
      pickupLocation: pickupCoords
        ? { address: pickupLocation, coords: pickupCoords }
        : null,
      dropoffLocation: dropoffCoords
        ? { address: dropoffLocation, coords: dropoffCoords }
        : null,
    });
  };

  /**
   * Validate booking before submission
   */
  const validateBooking = () => {
    if (!pickupLocation.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn điểm đón');
      return false;
    }

    if (!dropoffLocation.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn điểm đến');
      return false;
    }

    if (!pickupCoords || !dropoffCoords) {
      Alert.alert('Lỗi', 'Vui lòng chọn vị trí chính xác trên bản đồ');
      return false;
    }

    if (!distanceKm || distanceKm <= 0) {
      Alert.alert('Lỗi', 'Không thể tính toán khoảng cách');
      return false;
    }

    // Validate express service fields
    if (serviceType === 'express') {
      if (!packageDescription.trim()) {
        Alert.alert('Thiếu thông tin', 'Vui lòng mô tả gói hàng');
        return false;
      }

      if (!receiverName.trim()) {
        Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên người nhận');
        return false;
      }

      if (!isValidPhone(receiverPhone)) {
        Alert.alert(
          'Số điện thoại không hợp lệ',
          'Vui lòng nhập số điện thoại 10-11 số'
        );
        return false;
      }
    }

    return true;
  };

  /**
   * Book trip and send to backend
   */
  const handleBookTrip = async () => {
    if (!validateBooking()) {
      return;
    }

    try {
      setLoading(true);

      // Build payload with proper data types
      const payload = {
        pickupLocation: pickupLocation.trim(),
        dropoffLocation: dropoffLocation.trim(),
        pickupCoords,
        dropoffCoords,
        serviceType,
        note: note.trim() || undefined,
        paymentMethod,
        distanceKm,
        priceEstimate,
        // Include express service fields if applicable
        ...(serviceType === 'express' && {
          packageDescription: packageDescription.trim(),
          receiverName: receiverName.trim(),
          receiverPhone: receiverPhone.trim(),
        }),
        // Carpool options (create a pool instead of single)
        ...(isPool && { isPool: true, maxPassengers }),
      };

      console.log('📤 Booking payload:', payload);

      // Call API
      const response = await createTrip(payload, token);
      console.log('✅ Trip created:', response);

      // Show success message with trip ID
     Alert.alert(
     'Đặt xe thành công!',
     `Mã chuyến: ${response.trip._id}\nTài xế sẽ sớm nhận chuyến của bạn`,
     [
    {
      text: 'OK',
      onPress: () => {
        navigation.navigate('RiderTripTracking', {
          user,
          token,
          tripId: response.trip._id,
          initialTrip: response.trip, // truyền luôn object chuyến ban đầu
         });
       },
     },
   ]
    );
    } catch (err) {
      console.error('❌ Book trip error:', err);
      const msg =
        err.response?.data?.message || err.message || 'Có lỗi xảy ra';
      Alert.alert('Đặt xe thất bại', msg);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Tìm các chuyến ghép gần giống
   */
  const handleSearchPools = async () => {
    if (!validateBooking()) return;
    if (!pickupCoords || !dropoffCoords) {
      Alert.alert('Thiếu thông tin', 'Vui lòng chọn điểm đón và điểm đến');
      return;
    }

    try {
      setSearchingPool(true);
      const res = await searchPoolTrips({ pickupCoords, dropoffCoords, maxWaitMinutes: waitMinutes, serviceType }, token);
      setPoolResults(res.candidates || []);
      if ((res.candidates || []).length === 0) {
        Alert.alert('Không tìm thấy', 'Không có chuyến ghép phù hợp trong thời gian chờ đã chọn');
      }
    } catch (err) {
      console.error('Search pools error:', err);
      Alert.alert('Lỗi', err.message || 'Tìm chuyến ghép thất bại');
    } finally {
      setSearchingPool(false);
    }
  };

  const handleJoinPool = async (tripId) => {
    try {
      setLoading(true);
      const res = await joinPoolTrip(tripId, { pickupLocation, pickupCoords, dropoffLocation, dropoffCoords }, token);
      Alert.alert('Yêu cầu gửi thành công', 'Bạn đã gửi yêu cầu tham gia chuyến ghép');
      navigation.navigate('RiderTripTracking', { user, token, tripId: res.trip._id, initialTrip: res.trip });
    } catch (err) {
      console.error('Join pool error:', err);
      Alert.alert('Lỗi', err.message || 'Không thể gửi yêu cầu tham gia');
    } finally {
      setLoading(false);
    }
  };

  /* ===========================
     COMPONENTS
     =========================== */

  /**
   * Service type button component
   */
  const ServiceButton = ({ type, label, icon }) => {
    const active = serviceType === type;
    return (
      <TouchableOpacity
        style={[styles.serviceBtn, active && styles.serviceBtnActive]}
        onPress={() => setServiceType(type)}
      >
        <Ionicons
          name={icon}
          size={24}
          color={active ? '#043915' : '#666'}
        />
        <Text
          style={[styles.serviceText, active && styles.serviceTextActive]}
        >
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  /**
   * Payment method button component
   */
  const PaymentButton = ({ method, label, icon }) => {
    const active = paymentMethod === method;
    return (
      <TouchableOpacity
        style={[styles.paymentBtn, active && styles.paymentBtnActive]}
        onPress={() => setPaymentMethod(method)}
      >
        {icon}
        <Text
          style={[styles.paymentText, active && styles.paymentTextActive]}
        >
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  /* ===========================
     RENDER
     =========================== */

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Đặt chuyến xe</Text>
        <Text style={styles.headerSubtitle}>
          Xin chào, {user?.name || 'bạn'}!
        </Text>
      </View>

      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* ===== PICKUP LOCATION ===== */}
        <Text style={styles.label}>Điểm đón</Text>
        <TouchableOpacity
          style={styles.locationRow}
          onPress={() => openLocationPicker('pickup')}
        >
          <Ionicons name="location-outline" size={20} color="#4C763B" />
          <Text
            style={[
              styles.locationText,
              !pickupLocation && styles.placeholder,
            ]}
          >
            {pickupLocation || 'Chọn điểm đón trên bản đồ...'}
          </Text>
          <Ionicons name="chevron-forward" size={20} color="#aaa" />
        </TouchableOpacity>

        {/* ===== DROPOFF LOCATION ===== */}
        <Text style={styles.label}>Điểm đến</Text>
        <TouchableOpacity
          style={styles.locationRow}
          onPress={() => openLocationPicker('dropoff')}
        >
          <Ionicons name="flag-outline" size={20} color="#4C763B" />
          <Text
            style={[
              styles.locationText,
              !dropoffLocation && styles.placeholder,
            ]}
          >
            {dropoffLocation || 'Chọn điểm đến trên bản đồ...'}
          </Text>
          <Ionicons name="chevron-forward" size={20} color="#aaa" />
        </TouchableOpacity>

        {/* ===== DISTANCE ===== */}
        <Text style={styles.label}>Quãng đường dự kiến</Text>
        <View style={styles.infoBox}>
          <Ionicons
            name="swap-vertical-outline"
            size={20}
            color="#4C763B"
          />
          <Text style={styles.infoText}>
            {distanceKm
              ? `${distanceKm} km (được tính)`
              : 'Chưa đủ thông tin để tính quãng đường'}
          </Text>
        </View>

        {/* ===== PRICE ESTIMATE ===== */}
        <Text style={styles.label}>Giá được tính</Text>
        <View style={styles.infoBox}>
          <Ionicons name="cash-outline" size={20} color="#4C763B" />
          <View style={{ marginLeft: 8, flex: 1 }}>
            {priceEstimate ? (
              <>
                <Text style={[styles.infoText, styles.priceText]}>
                  {formatPrice(priceEstimate)} đ
                </Text>
                <Text style={styles.subInfoText}>
                  {serviceType === 'bike'
                    ? 'Xe máy'
                    : serviceType === 'car'
                    ? 'Ô tô 4 chỗ'
                    : 'Giao hàng'}{' '}
                  – giá mang tính chất tham khảo
                </Text>
              </>
            ) : (
              <Text style={styles.infoText}>
                Vui lòng chọn cả điểm đón và điểm đến để được tính giá.
              </Text>
            )}
          </View>
        </View>

        {/* ===== SERVICE TYPE ===== */}
        <Text style={styles.label}>Chọn loại xe</Text>
        <View style={styles.serviceRow}>
          <ServiceButton type="bike" label="Xe máy" icon="bicycle-outline" />
          <ServiceButton type="car" label="Ô tô 4 chỗ" icon="car-outline" />
          <ServiceButton
            type="express"
            label="Giao hàng"
            icon="cube-outline"
          />
        </View>

        {/* ===== POOL SEARCH ===== */}
        <View style={styles.poolRow}>
          <Text style={styles.label}>Xe ghép</Text>
          <View style={styles.poolControls}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Switch value={isPoolSearch} onValueChange={setIsPoolSearch} />
              <Text style={{ marginLeft: 8 }}>{isPoolSearch ? 'Tìm chuyến ghép' : 'Không tìm'}</Text>
            </View>
            {isPoolSearch && (
              <View style={styles.waitControls}>
                <Text style={styles.smallLabel}>Thời gian chờ</Text>
                <View style={{ flexDirection: 'row', marginTop: 8 }}>
                  {[3, 5, 10].map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.waitBtn, waitMinutes === m && styles.waitBtnActive]}
                      onPress={() => setWaitMinutes(m)}
                    >
                      <Text style={[styles.waitText, waitMinutes === m && styles.waitTextActive]}>{m} phút</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity style={styles.findPoolBtn} onPress={handleSearchPools} disabled={searchingPool}>
                  <Text style={styles.findPoolText}>{searchingPool ? 'Đang tìm...' : 'Tìm chuyến ghép'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* Pool results list */}
        {isPoolSearch && poolResults.length > 0 && (
          <View style={{ marginTop: 12 }}>
            <Text style={styles.label}>Kết quả ghép</Text>
            <FlatList
              data={poolResults}
              keyExtractor={(it) => it.trip._id}
              renderItem={({ item }) => {
                const myPricing = item.pricing.breakdown.find((b) => b.passengerId === 'requesting') || item.pricing.breakdown[item.pricing.breakdown.length - 1];
                return (
                  <View style={styles.poolItem}>
                    <Text style={styles.poolItemTitle}>Chuyến bởi: {item.trip.rider?.name || 'Người dùng'}</Text>
                    <Text>Ghế trống: {item.seatsLeft}</Text>
                    <Text>Detour: {item.detourKm} km</Text>
                    <Text>Giá ước: {myPricing ? `${myPricing.discounted.toLocaleString('vi-VN')} đ` : '—'}</Text>
                    <TouchableOpacity style={styles.joinBtn} onPress={() => handleJoinPool(item.trip._id)}>
                      <Text style={styles.joinBtnText}>Gửi yêu cầu tham gia</Text>
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          </View>
        )}

        {/* ===== EXPRESS SERVICE INFO ===== */}
        {showPackageInfo && (
          <>
            <Text style={styles.label}>Thông tin gói hàng</Text>

            {/* Package description */}
            <Text style={styles.sublabel}>Mô tả gói hàng</Text>
            <View style={styles.inputBox}>
              <TextInput
                placeholder="Ví dụ: Tài liệu, quần áo, thức ăn..."
                value={packageDescription}
                onChangeText={setPackageDescription}
                placeholderTextColor="#999"
                style={styles.inputText}
              />
            </View>

            {/* Receiver name */}
            <Text style={styles.sublabel}>Tên người nhận</Text>
            <View style={styles.inputBox}>
              <TextInput
                placeholder="Ví dụ: Anh A, Chị B..."
                value={receiverName}
                onChangeText={setReceiverName}
                placeholderTextColor="#999"
                style={styles.inputText}
              />
            </View>

            {/* Receiver phone */}
            <Text style={styles.sublabel}>Số điện thoại người nhận</Text>
            <View style={styles.inputBox}>
              <TextInput
                placeholder="09xxxxxxxxx"
                value={receiverPhone}
                onChangeText={setReceiverPhone}
                keyboardType="phone-pad"
                maxLength={11}
                placeholderTextColor="#999"
                style={styles.inputText}
              />
            </View>
          </>
        )}

        {/* ===== NOTE ===== */}
        <Text style={styles.label}>Ghi chú cho tài xế (tùy chọn)</Text>
        <View style={styles.noteInput}>
          <TextInput
            placeholder="Ví dụ: Đứng trước cổng chính, mặc áo xanh..."
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={200}
            placeholderTextColor="#999"
            style={styles.noteText}
          />
          <Text style={styles.charCount}>{note.length}/200</Text>
        </View>

        {/* ===== PAYMENT METHOD ===== */}
        <Text style={styles.label}>Phương thức thanh toán</Text>
        <View style={styles.paymentRow}>
          <PaymentButton
            method="cash"
            label="Tiền mặt"
            icon={<Ionicons name="cash-outline" size={20} color="#666" />}
          />
          <PaymentButton
            method="wallet"
            label="Ví MoMo"
            icon={
              <MaterialIcons
                name="account-balance-wallet"
                size={20}
                color="#666"
              />
            }
          />
        </View>

        {/* ===== BOOK BUTTON ===== */}
        <TouchableOpacity
          style={[styles.bookButton, loading && styles.bookButtonDisabled]}
          onPress={handleBookTrip}
          disabled={loading}
        >
          {loading ? (
            <>
              <ActivityIndicator size="small" color="#fff" />
              <Text style={styles.bookButtonText}>Đang đặt chuyến...</Text>
            </>
          ) : (
            <>
              <MaterialIcons name="directions-bike" size={24} color="#fff" />
              <Text style={styles.bookButtonText}>Đặt xe ngay</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Bottom spacing */}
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
    backgroundColor: '#CEE3B3',
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#043915',
  },
  headerSubtitle: {
    fontSize: 15,
    color: '#355527',
    marginTop: 4,
  },
  container: {
    flex: 1,
    padding: 16,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  sublabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#555',
    marginTop: 10,
    marginBottom: 6,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  locationText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
    color: '#333',
  },
  placeholder: {
    color: '#999',
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  infoText: {
    fontSize: 14,
    color: '#333',
    marginLeft: 8,
  },
  priceText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#388E3C',
  },
  subInfoText: {
    fontSize: 12,
    color: '#777',
    marginTop: 2,
    marginLeft: 2,
  },
  serviceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  poolRow: {
    marginTop: 12,
  },
  poolControls: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  waitControls: {
    marginTop: 8,
  },
  waitBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#F1F3E8',
    borderRadius: 8,
    marginRight: 8,
  },
  waitBtnActive: {
    backgroundColor: '#FFFD8F',
  },
  waitText: {
    color: '#333',
  },
  waitTextActive: {
    color: '#043915',
    fontWeight: '600',
  },
  findPoolBtn: {
    marginTop: 10,
    backgroundColor: '#4C763B',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  findPoolText: {
    color: '#fff',
    fontWeight: '600',
  },
  poolItem: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eee',
    marginBottom: 10,
  },
  poolItemTitle: {
    fontWeight: '600',
    marginBottom: 6,
  },
  joinBtn: {
    marginTop: 8,
    backgroundColor: '#FFB74D',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  joinBtnText: {
    color: '#fff',
    fontWeight: '700',
  },
  serviceBtn: {
    flex: 1,
    backgroundColor: '#E8EDD9',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  serviceBtnActive: {
    backgroundColor: '#FFFD8F',
  },
  serviceText: {
    marginTop: 6,
    fontSize: 13,
    color: '#555',
  },
  serviceTextActive: {
    color: '#043915',
    fontWeight: '600',
  },
  inputBox: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eee',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inputText: {
    fontSize: 14,
    color: '#333',
  },
  noteInput: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eee',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    minHeight: 80,
  },
  noteText: {
    fontSize: 14,
    color: '#333',
    textAlignVertical: 'top',
  },
  charCount: {
    fontSize: 11,
    color: '#999',
    textAlign: 'right',
    marginTop: 4,
  },
  paymentRow: {
    flexDirection: 'row',
    marginTop: 8,
    justifyContent: 'space-between',
  },
  paymentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EDD9',
    paddingVertical: 12,
    borderRadius: 12,
    marginHorizontal: 6,
  },
  paymentBtnActive: {
    backgroundColor: '#FFFD8F',
  },
  paymentText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#555',
  },
  paymentTextActive: {
    color: '#043915',
    fontWeight: '600',
  },
  bookButton: {
    flexDirection: 'row',
    backgroundColor: '#4C763B',
    marginTop: 30,
    marginBottom: 20,
    paddingVertical: 16,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bookButtonDisabled: {
    opacity: 0.6,
  },
  bookButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
    marginLeft: 10,
  },
});
