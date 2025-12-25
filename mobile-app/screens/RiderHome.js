import React, { useState, useEffect } from 'react';
import { useIsFocused } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import {
  Ionicons,
  Feather,
  MaterialIcons,
  FontAwesome5,
} from '@expo/vector-icons';
import { getRiderTrips } from '../services/api';

export default function RiderHome({ route, navigation }) {
  const { user, token } = route.params || {};
  const [activeTab, setActiveTab] = useState('home');

  const services = [
    {
      key: 'bike',
      label: 'Xe máy',
      icon: <FontAwesome5 name="motorcycle" size={30} color="#043915" />,
    },
    {
      key: 'car',
      label: 'Ô tô',
      icon: <Ionicons name="car-outline" size={32} color="#043915" />,
    },
    {
      key: 'share',
      label: 'Xe ghép',
      icon: <MaterialIcons name="groups" size={34} color="#043915" />,
    },
    {
      key: 'delivery',
      label: 'Giao hàng',
      icon: <Feather name="package" size={30} color="#043915" />,
    },
  ];

  const [recentTrips, setRecentTrips] = useState([]);
  const isFocused = useIsFocused();

  const loadRecentTrips = async () => {
    if (!token) return;
    try {
      const res = await getRiderTrips(token);
      const list = res.trips || [];
      setRecentTrips(list.slice(0, 3));
    } catch (err) {
      console.log('Load recent trips error:', err.message);
    }
  };

  useEffect(() => {
    if (token && isFocused) loadRecentTrips();
  }, [token, isFocused]);

  // Nhấn dịch vụ -> sang màn BookRide
  const handleServicePress = (key) => {
    let defaultServiceType = 'bike';

    if (key === 'bike') defaultServiceType = 'bike';
    if (key === 'car') defaultServiceType = 'car';
    if (key === 'delivery') defaultServiceType = 'express';
    if (key === 'share') defaultServiceType = 'express';

    navigation.navigate('BookRide', {
      user,
      token,
      defaultServiceType,
      pickupLocation: null,
      dropoffLocation: null,
    });
  };

  // Nhấn ô tìm kiếm -> qua LocationPicker
  const handleOpenLocationPicker = () => {
    navigation.navigate('LocationPicker', {
      user,
      token,
      mode: 'pickup',
      pickupLocation: null,
      dropoffLocation: null,
    });
  };

  // Nhấn avatar -> sang Profile
  const handleOpenProfile = () => {
    navigation.navigate('Profile', {
      user,
      token,
    });
  };

  const renderTripCard = ({ item }) => (
    <TouchableOpacity style={styles.tripCard} onPress={() => navigation.navigate('RiderTripTracking', { tripId: item._id, token, user, initialTrip: item })}>
      <View style={styles.tripIconBox}>
        <Ionicons name={item.icon} size={24} color="#4C763B" />
      </View>
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={styles.tripName}>{item.name}</Text>
        <Text style={styles.tripMeta}>
          {item.distance} • {item.time}
        </Text>
      </View>
      <Ionicons name="chevron-forward-outline" size={20} color="#999" />
    </TouchableOpacity>
  );

  const handleTabPress = (tab) => {
    if (tab === 'payment') {
      navigation.navigate('Payment', {
        user,
        token,
      });
      return;
    }
    if (tab === 'activity') {
      console.log('TODO: Navigate to Activity screen');
      return;
    }
    if (tab === 'chat') {
      console.log('TODO: Navigate to Chat screen');
      return;
    }
    setActiveTab(tab);
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerWrapper}>
          <View style={styles.headerTopRow}>
            {/* Ô tìm kiếm -> mở LocationPicker */}
            <TouchableOpacity
              style={styles.searchContainer}
              onPress={handleOpenLocationPicker}
            >
              <Feather name="search" size={18} color="#666" />
              <TextInput
                placeholder="Tìm kiếm địa chỉ"
                placeholderTextColor="#888"
                style={styles.searchInput}
                editable={false}
              />
            </TouchableOpacity>

            {/* Avatar -> Profile */}
            <TouchableOpacity
              style={styles.avatarWrapper}
              onPress={handleOpenProfile}
            >
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarInitial}>
                  {user?.name ? user.name[0].toUpperCase() : 'U'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          <Text style={styles.greeting}>
            Xin chào, {user?.name || 'bạn'} 👋
          </Text>
        </View>

        {/* Service Grid */}
        <View style={styles.serviceGridContainer}>
          {services.map((service) => (
            <TouchableOpacity
              key={service.key}
              style={styles.serviceItem}
              onPress={() => handleServicePress(service.key)}
            >
              <View style={styles.serviceIconWrapper}>{service.icon}</View>
              <Text style={styles.serviceLabel}>{service.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Recent Trips */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Chuyến đi gần đây</Text>
            <TouchableOpacity onPress={() => navigation.navigate('RiderMyTrips', { user, token })}>
              <Text style={styles.seeAll}>Xem tất cả</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={recentTrips}
            scrollEnabled={false}
            renderItem={renderTripCard}
            keyExtractor={(item) => item.id}
          />
        </View>

        {/* Promotions */}
        <View style={styles.promoSection}>
          <Text style={styles.sectionTitle}>Khuyến mãi</Text>
          <TouchableOpacity style={styles.promoCard}>
            <View style={styles.promoGradient}>
              <Text style={styles.promoText}>
                🎉 Giảm 50% cho chuyến đầu tiên
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        <TabItem
          label="Trang chủ"
          active={activeTab === 'home'}
          icon={
            <Ionicons
              name={activeTab === 'home' ? 'home' : 'home-outline'}
              size={24}
              color={activeTab === 'home' ? '#043915' : '#9E9E9E'}
            />
          }
          onPress={() => handleTabPress('home')}
        />

        <TabItem
          label="Thanh toán"
          active={activeTab === 'payment'}
          icon={
            <MaterialIcons
              name="payment"
              size={24}
              color={activeTab === 'payment' ? '#043915' : '#9E9E9E'}
            />
          }
          onPress={() => handleTabPress('payment')}
        />

        <TabItem
          label="Hoạt động"
          active={activeTab === 'activity'}
          icon={
            <Feather
              name="clipboard"
              size={24}
              color={activeTab === 'activity' ? '#043915' : '#9E9E9E'}
            />
          }
          onPress={() => handleTabPress('activity')}
        />

        <TabItem
          label="Tin nhắn"
          active={activeTab === 'chat'}
          icon={
            <Ionicons
              name={activeTab === 'chat' ? 'chatbubble' : 'chatbubble-outline'}
              size={24}
              color={activeTab === 'chat' ? '#043915' : '#9E9E9E'}
            />
          }
          onPress={() => handleTabPress('chat')}
        />
      </View>
    </View>
  );
}

function TabItem({ label, icon, active, onPress }) {
  return (
    <TouchableOpacity style={styles.tabItem} onPress={onPress}>
      {icon}
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const PRIMARY_BG = '#CEE3B3';
const LIGHT_BG = '#F8F9F4';

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: LIGHT_BG,
  },
  scrollContent: {
    paddingBottom: 80,
  },

  /* Header */
  headerWrapper: {
    backgroundColor: PRIMARY_BG,
    paddingTop: 45,
    paddingHorizontal: 16,
    paddingBottom: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchContainer: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 25,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    marginLeft: 6,
    fontSize: 14,
    color: '#333',
  },
  avatarWrapper: {
    width: 40,
    height: 40,
  },
  avatarCircle: {
    flex: 1,
    backgroundColor: '#FFFD8F',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  avatarInitial: {
    fontSize: 16,
    fontWeight: '700',
    color: '#043915',
  },
  greeting: {
    fontSize: 16,
    fontWeight: '600',
    color: '#043915',
    marginTop: 12,
  },

  /* Service Grid */
  serviceGridContainer: {
    marginTop: 20,
    paddingHorizontal: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  serviceItem: {
    width: '22%',
    alignItems: 'center',
    marginBottom: 20,
  },
  serviceIconWrapper: {
    width: 70,
    height: 70,
    backgroundColor: '#D9EAC1',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  serviceLabel: {
    fontSize: 12,
    color: '#333',
    textAlign: 'center',
  },

  /* Section */
  sectionContainer: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  seeAll: {
    fontSize: 12,
    color: '#4C763B',
    fontWeight: '600',
  },

  /* Trip Card */
  tripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  tripIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F0F8E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tripName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  tripMeta: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },

  /* Promo */
  promoSection: {
    marginTop: 20,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  promoCard: {
    marginTop: 12,
    backgroundColor: '#FFFD8F',
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  promoGradient: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  promoText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#043915',
    textAlign: 'center',
  },

  /* Tab bar */
  tabBar: {
    height: 64,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#ddd',
    backgroundColor: '#fff',
  },
  tabItem: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 11,
    color: '#9E9E9E',
    marginTop: 4,
  },
  tabLabelActive: {
    color: '#043915',
    fontWeight: '600',
  },
});