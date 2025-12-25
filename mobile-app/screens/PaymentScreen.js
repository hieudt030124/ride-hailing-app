import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert, Linking } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { linkMomoWallet, createMomoIntent, getMomoStatus } from '../services/api';

export default function PaymentScreen({ route, navigation }) {
  const { user, token } = route.params || {};
  const [momoLinked, setMomoLinked] = useState(false);

  // Demo data (sau này bạn thay bằng API)
  const transactions = useMemo(
    () => [
      { id: 't1', title: 'Chuyến đi xe máy', time: '12/12/2025 20:10', amount: -35000 },
      { id: 't2', title: 'Chuyến đi ô tô', time: '11/12/2025 18:30', amount: -78000 },
      { id: 't3', title: 'Nạp ví MoMo', time: '10/12/2025 21:05', amount: 100000 },
    ],
    []
  );

  const balance = useMemo(() => {
    const sum = transactions.reduce((acc, t) => acc + t.amount, 0);
    return Math.max(sum, 0);
  }, [transactions]);

  const handleLinkMomo = async () => {
    try {
      const res = await linkMomoWallet('0900000000', token);
      setMomoLinked(true);
      Alert.alert('Thành công', `Đã liên kết ví MoMo: ${res.momoPhone}`);
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể liên kết MoMo');
    }
  };

  const handlePayWithMomo = async () => {
    const { trip } = route.params || {};
    if (!trip) return Alert.alert('Không có chuyến để thanh toán');

    try {
      const intent = await createMomoIntent({ tripId: trip._id, amount: trip.priceEstimate }, token);
      const { paymentUrl, transactionId } = intent;
      if (!paymentUrl) return Alert.alert('Lỗi', 'Không nhận được đường dẫn thanh toán');

      Linking.openURL(paymentUrl).catch(() => {
        Alert.alert('Lỗi', 'Không thể mở ứng dụng thanh toán');
      });

      // Poll status for a short period
      const start = Date.now();
      const timeout = 20000;

      const poll = async () => {
        try {
          const st = await getMomoStatus(transactionId, token);
          if (st.status === 'paid') {
            Alert.alert('Thanh toán thành công', 'MoMo đã xác nhận thanh toán');
            navigation.goBack();
            return;
          }
          if (Date.now() - start > timeout) {
            Alert.alert('Thông báo', 'Thanh toán đang chờ xử lý, kiểm tra sau trong mục giao dịch');
            return;
          }
          setTimeout(poll, 2000);
        } catch (err) {
          console.warn('Polling momo status error:', err.message);
          setTimeout(poll, 2000);
        }
      };

      poll();
    } catch (err) {
      Alert.alert('Lỗi thanh toán', err.message || 'Không thể tạo giao dịch thanh toán');
    }
  };

  const renderItem = ({ item }) => {
    const isPlus = item.amount >= 0;
    return (
      <View style={styles.txItem}>
        <View style={{ flex: 1 }}>
          <Text style={styles.txTitle}>{item.title}</Text>
          <Text style={styles.txTime}>{item.time}</Text>
        </View>
        <Text style={[styles.txAmount, { color: isPlus ? '#2E7D32' : '#D32F2F' }]}>
          {isPlus ? '+' : '-'}
          {Math.abs(item.amount).toLocaleString('vi-VN')}đ
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={26} color="#043915" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Thanh toán</Text>
      </View>

      {/* Wallet card */}
      <View style={styles.walletCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <MaterialIcons name="account-balance-wallet" size={22} color="#043915" />
          <Text style={styles.walletTitle}> Ví XMove</Text>
        </View>

        <Text style={styles.balanceText}>
          Số dư: <Text style={{ fontWeight: '800' }}>{balance.toLocaleString('vi-VN')}đ</Text>
        </Text>

        <TouchableOpacity
          style={[styles.momoBtn, momoLinked && { opacity: 0.7 }]}
          onPress={handleLinkMomo}
          disabled={momoLinked}
        >
          <Ionicons name="wallet-outline" size={18} color="#fff" />
          <Text style={styles.momoText}>
            {momoLinked ? 'Đã liên kết MoMo' : 'Liên kết ví MoMo'}
          </Text>
        </TouchableOpacity>

        {route.params && route.params.trip && (
          <TouchableOpacity style={[styles.payBtn]} onPress={handlePayWithMomo}>
            <Ionicons name="card-outline" size={18} color="#fff" />
            <Text style={[styles.momoText, { marginLeft: 8 }]}>Thanh toán bằng MoMo</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.smallNote}>* MoMo hiện đang demo (chưa tích hợp thanh toán thật).</Text>
      </View>

      {/* Recent transactions */}
      <Text style={styles.sectionTitle}>Giao dịch gần đây</Text>

      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 16 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8F9F4' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 12,
    paddingHorizontal: 16,
    backgroundColor: '#CEE3B3',
  },
  headerTitle: { marginLeft: 12, fontSize: 18, fontWeight: '700', color: '#043915' },

  walletCard: {
    margin: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#FFFD8F',
  },
  walletTitle: { fontSize: 16, fontWeight: '800', color: '#043915' },
  balanceText: { marginTop: 10, fontSize: 14, color: '#333' },

  momoBtn: {
    marginTop: 12,
    flexDirection: 'row',
    backgroundColor: '#D82D8B',
    paddingVertical: 10,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  payBtn: {
    marginTop: 12,
    flexDirection: 'row',
    backgroundColor: '#00A7E6',
    paddingVertical: 10,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  momoText: { color: '#fff', marginLeft: 8, fontWeight: '700' },
  smallNote: { marginTop: 8, fontSize: 12, color: '#666' },

  sectionTitle: { marginLeft: 16, marginTop: 4, marginBottom: 8, fontSize: 15, fontWeight: '700' },

  txItem: {
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  txTitle: { fontSize: 14, fontWeight: '700', color: '#333' },
  txTime: { marginTop: 2, fontSize: 12, color: '#777' },
  txAmount: { fontSize: 14, fontWeight: '800' },
});
