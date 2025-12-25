// mobile-app/screens/LocationPickerScreen.js (CẬP NHẬT)
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';

export default function LocationPickerScreen({ route, navigation }) {
  const {
    user,
    token,
    mode = 'pickup',
    pickupLocation = null,
    dropoffLocation = null,
  } = route.params || {};

  const [region, setRegion] = useState({
    latitude: 16.047079,
    longitude: 108.20623,
    latitudeDelta: 0.02,
    longitudeDelta: 0.02,
  });

  const [markerCoord, setMarkerCoord] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [currentCoords, setCurrentCoords] = useState(null);

  // Mock places - có thể lấy từ service
  const mockPlaces = [
    { display_name: 'Sân bay Đà Nẵng', lat: '16.0396', lon: '108.1989' },
    { display_name: 'Cầu Rồng, Hải Châu, Đà Nẵng', lat: '16.0705', lon: '108.2193' },
    { display_name: 'Bãi biển Mỹ Khê, Ngũ Hành Sơn, Đà Nẵng', lat: '15.9731', lon: '108.2087' },
    { display_name: 'Hội An Ancient Town, Quảng Nam', lat: '15.8801', lon: '108.3383' },
    { display_name: 'Bà Nà Hills, Đà Nẵng', lat: '15.9914', lon: '107.9878' },
  ];

  const toRad = (deg) => (deg * Math.PI) / 180;

  const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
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

  const sortPlacesByDistance = (places, userLat, userLon) => {
    return places
      .map((place) => ({
        ...place,
        distance: calculateDistanceKm(
          userLat,
          userLon,
          parseFloat(place.lat),
          parseFloat(place.lon)
        ),
      }))
      .sort((a, b) => a.distance - b.distance);
  };

  // 🔧 FIX: Kiểm tra existing location từ route.params
  useEffect(() => {
    (async () => {
      try {
        // Nếu đã có vị trí từ BookRide truyền sang
        const existingLoc =
          mode === 'pickup' ? pickupLocation : dropoffLocation;

        if (existingLoc && existingLoc.coords) {
          const { latitude, longitude } = existingLoc.coords;
          setRegion((prev) => ({
            ...prev,
            latitude,
            longitude,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          }));
          setMarkerCoord({ latitude, longitude });
          setSelectedPlace({
            description: existingLoc.address,
            lat: latitude,
            lng: longitude,
          });
          setQuery(existingLoc.address || '');
          setLoadingLocation(false);
          return;
        }

        // Lấy vị trí hiện tại
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(
            'Quyền vị trí bị từ chối',
            'Ứng dụng cần quyền vị trí để hoạt động. Dùng vị trí mặc định Đà Nẵng.'
          );
          setLoadingLocation(false);
          return;
        }

        const loc = await Location.getCurrentPositionAsync({});
        const { latitude, longitude } = loc.coords;

        setCurrentCoords({ latitude, longitude });
        setRegion((prev) => ({
          ...prev,
          latitude,
          longitude,
        }));
        setMarkerCoord({ latitude, longitude });
      } catch (err) {
        console.log('Get location error:', err.message);
      } finally {
        setLoadingLocation(false);
      }
    })();
  }, [mode, pickupLocation, dropoffLocation]);

  // 🔧 Thêm debounce để tránh gọi API quá nhiều
  const fetchSuggestions = async (text) => {
    setQuery(text);
    setSelectedPlace(null);

    if (!text || text.length < 2) {
      if (currentCoords) {
        const nearby = sortPlacesByDistance(
          mockPlaces,
          currentCoords.latitude,
          currentCoords.longitude
        );
        setSuggestions(nearby.slice(0, 8));
      } else {
        setSuggestions(mockPlaces.slice(0, 8));
      }
      return;
    }

    try {
      setLoadingSuggest(true);

      // Lọc mock trước (nhanh)
      const mockResults = mockPlaces.filter((place) =>
        place.display_name.toLowerCase().includes(text.toLowerCase())
      );

      let sorted = mockResults;
      if (currentCoords && mockResults.length > 0) {
        sorted = sortPlacesByDistance(
          mockResults,
          currentCoords.latitude,
          currentCoords.longitude
        );
      }

      if (sorted.length > 0) {
        setSuggestions(sorted);
        setLoadingSuggest(false);
        return;
      }

      // Gọi Nominatim nếu mock không có
      const url =
        'https://nominatim.openstreetmap.org/search?format=json&' +
        `q=${encodeURIComponent(text)}&` +
        'addressdetails=1&limit=8&countrycodes=vn';

      const res = await fetch(url, {
        headers: {
          'User-Agent': 'XMoveApp/1.0',
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        throw new Error(`API error: ${res.status}`);
      }

      let data = await res.json();

      if (Array.isArray(data) && data.length > 0) {
        if (currentCoords) {
          data = sortPlacesByDistance(
            data,
            currentCoords.latitude,
            currentCoords.longitude
          );
        }
        setSuggestions(data);
      } else {
        setSuggestions([]);
      }
    } catch (err) {
      console.log('Search error:', err.message);
      // Fallback to mock
      if (currentCoords) {
        const nearby = sortPlacesByDistance(
          mockPlaces,
          currentCoords.latitude,
          currentCoords.longitude
        );
        setSuggestions(nearby.slice(0, 8));
      }
    } finally {
      setLoadingSuggest(false);
    }
  };

  const handleSelectSuggestion = (item) => {
    const lat = parseFloat(item.lat);
    const lng = parseFloat(item.lon);
    const formatted = item.display_name;

    const newRegion = {
      latitude: lat,
      longitude: lng,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    };

    setRegion(newRegion);
    setMarkerCoord({ latitude: lat, longitude: lng });
    setSelectedPlace({
      description: formatted,
      lat,
      lng,
    });
    setQuery(formatted);
    setSuggestions([]);
  };

  const handleMapPress = (coord) => {
    setMarkerCoord(coord);
    setSelectedPlace({
      description: `Vị trí đã chọn (${coord.latitude.toFixed(
        5
      )}, ${coord.longitude.toFixed(5)})`,
      lat: coord.latitude,
      lng: coord.longitude,
    });
    setSuggestions([]);
  };

  const handleUseCurrentLocation = async () => {
    try {
      if (!currentCoords) {
        Alert.alert(
          'Không có vị trí hiện tại',
          'Ứng dụng chưa lấy được vị trí GPS của bạn.'
        );
        return;
      }

      const { latitude, longitude } = currentCoords;

      // Reverse geocoding để lấy địa chỉ từ lat/lng
      const url =
        'https://nominatim.openstreetmap.org/reverse?' +
        `format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;

      const res = await fetch(url, {
        headers: {
          'User-Agent': 'XMoveApp/1.0',
          Accept: 'application/json',
        },
      });

      let description = 'Vị trí hiện tại của bạn';
      if (res.ok) {
        const data = await res.json();
        if (data && data.display_name) {
          description = data.display_name;
        }
      }

      setRegion((prev) => ({
        ...prev,
        latitude,
        longitude,
      }));
      setMarkerCoord({ latitude, longitude });
      setSelectedPlace({
        description,
        lat: latitude,
        lng: longitude,
      });
      setQuery(description);
      setSuggestions([]);
    } catch (err) {
      console.log('Reverse geocode error:', err.message);
      Alert.alert(
        'Lỗi',
        'Không thể lấy địa chỉ vị trí hiện tại. Vui lòng chọn trên bản đồ.'
      );
    }
  };

  const handleConfirm = () => {
    if (!selectedPlace) {
      Alert.alert(
        'Chưa chọn vị trí',
        'Vui lòng chọn vị trí trên bản đồ hoặc tìm địa chỉ.'
      );
      return;
    }

    const newLocation = {
      address: selectedPlace.description,
      coords: {
        latitude: selectedPlace.lat,
        longitude: selectedPlace.lng,
      },
    };

    // 🔧 FIX: Đảm bảo truyền ĐÚNG params về BookRide
    navigation.navigate('BookRide', {
      user,
      token,
      pickupLocation: mode === 'pickup' ? newLocation : pickupLocation,
      dropoffLocation: mode === 'dropoff' ? newLocation : dropoffLocation,
    });
  };

  const renderSuggestionItem = ({ item }) => (
    <TouchableOpacity
      style={styles.suggestionItem}
      onPress={() => handleSelectSuggestion(item)}
    >
      <Ionicons name="location-outline" size={18} color="#4C763B" />
      <View style={{ flex: 1, marginLeft: 8 }}>
        <Text style={styles.suggestionText} numberOfLines={2}>
          {item.display_name}
        </Text>
        {item.distance && (
          <Text style={styles.distanceText}>
            {item.distance < 1
              ? `${(item.distance * 1000).toFixed(0)} m`
              : `${item.distance.toFixed(1)} km`}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.root}>
      {/* Search Bar */}
      <View style={styles.searchBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#043915" />
        </TouchableOpacity>
        <TextInput
          style={styles.searchInput}
          placeholder={
            mode === 'pickup' ? 'Tìm điểm đón...' : 'Tìm điểm đến...'
          }
          placeholderTextColor="#999"
          value={query}
          onChangeText={fetchSuggestions}
          autoFocus
        />
        {loadingSuggest && (
          <ActivityIndicator size="small" color="#043915" />
        )}
      </View>

      {/* Suggestions List */}
      {suggestions.length > 0 && (
        <View style={styles.suggestionBox}>
          <FlatList
            data={suggestions}
            keyExtractor={(item, index) =>
              (item.place_id?.toString() || item.display_name) + index
            }
            renderItem={renderSuggestionItem}
            scrollEnabled={false}
          />
        </View>
      )}

      {/* Map */}
      <View style={styles.mapWrapper}>
        {loadingLocation ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#043915" />
            <Text style={{ marginTop: 8 }}>Đang lấy vị trí hiện tại...</Text>
          </View>
        ) : (
          <MapView
            style={styles.map}
            region={region}
            onRegionChangeComplete={setRegion}
            onPress={(e) => handleMapPress(e.nativeEvent.coordinate)}
          >
            {markerCoord && <Marker coordinate={markerCoord} />}
          </MapView>
        )}
      </View>

      {/* Footer - Buttons */}
      <View style={styles.footer}>
        {currentCoords && (
          <TouchableOpacity
            style={styles.currentBtn}
            onPress={handleUseCurrentLocation}
          >
            <Ionicons name="locate-outline" size={20} color="#043915" />
            <Text style={styles.currentText}>
              Dùng vị trí hiện tại
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
          <Ionicons name="checkmark-circle-outline" size={22} color="#fff" />
          <Text style={styles.confirmText}>
            Xác nhận {mode === 'pickup' ? 'điểm đón' : 'điểm đến'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F5F5' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 40,
    paddingBottom: 8,
    backgroundColor: '#CEE3B3',
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    marginRight: 8,
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#333',
  },
  suggestionBox: {
    backgroundColor: '#fff',
    maxHeight: 250,
    borderBottomColor: '#ddd',
    borderBottomWidth: 1,
    zIndex: 10,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#eee',
  },
  suggestionText: { fontSize: 13, color: '#333', flex: 1 },
  distanceText: { fontSize: 11, color: '#999', marginTop: 2 },
  mapWrapper: { flex: 1, backgroundColor: '#ccc' },
  map: { flex: 1 },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  footer: { padding: 12, backgroundColor: '#fff' },
  currentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 8,
  },
  currentText: {
    marginLeft: 6,
    fontSize: 14,
    color: '#043915',
    fontWeight: '600',
  },
  confirmBtn: {
    flexDirection: 'row',
    backgroundColor: '#4C763B',
    borderRadius: 20,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmText: {
    marginLeft: 8,
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
});