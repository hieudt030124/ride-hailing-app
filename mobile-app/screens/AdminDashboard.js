import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { getAdminStats, getAdminUsers, createAdminUser, updateAdminUser, deleteAdminUser } from '../services/api';

export default function AdminDashboard({ route, navigation }) {
  const { user, token } = route.params || {};

  const [stats, setStats] = useState(null);
  const [usersRes, setUsersRes] = useState({ users: [], total: 0, page: 1 });
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');

  // Create user modal
  const [showCreate, setShowCreate] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', phone: '', email: '', password: '', role: 'rider' });

  useEffect(() => {
    if (!token) return;
    fetchStats();
    fetchUsers();
  }, [token]);

  const fetchStats = async () => {
    try {
      const res = await getAdminStats(token);
      setStats(res);
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể lấy thống kê');
    }
  };

  const fetchUsers = async (opts = {}) => {
    try {
      setLoading(true);
      const res = await getAdminUsers({ page: opts.page || 1, limit: 30, search: opts.search || search }, token);
      setUsersRes({ users: res.users, total: res.total, page: res.page });
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể lấy danh sách người dùng');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async () => {
    if (!newUser.name || (!newUser.phone && !newUser.email) || !newUser.password) {
      Alert.alert('Vui lòng nhập tên, mật khẩu và ít nhất phone hoặc email');
      return;
    }

    try {
      setLoading(true);
      await createAdminUser(newUser, token);
      setShowCreate(false);
      setNewUser({ name: '', phone: '', email: '', password: '', role: 'rider' });
      fetchUsers();
      fetchStats();
      Alert.alert('Thành công', 'Tạo người dùng thành công');
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể tạo người dùng');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (u) => {
    if (String(u._id) === String(user._id)) {
      Alert.alert('Không thể', 'Bạn không thể thay đổi trạng thái của chính mình');
      return;
    }
    try {
      setLoading(true);
      await updateAdminUser(u._id, { isActive: !u.isActive }, token);
      fetchUsers();
      fetchStats();
    } catch (err) {
      Alert.alert('Lỗi', err.message || 'Không thể cập nhật');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = (u) => {
    if (String(u._id) === String(user._id)) {
      Alert.alert('Không thể', 'Bạn không thể vô hiệu hóa chính mình');
      return;
    }
    Alert.alert('Xác nhận', `Bạn có chắc muốn vô hiệu hóa người dùng ${u.name}?`, [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Vô hiệu hóa', style: 'destructive', onPress: async () => {
        try {
          setLoading(true);
          await deleteAdminUser(u._id, token, false);
          fetchUsers();
          fetchStats();
        } catch (err) {
          Alert.alert('Lỗi', err.message || 'Không thể xóa');
        } finally {
          setLoading(false);
        }
      } }
    ]);
  };

  const renderUser = ({ item }) => (
    <View style={styles.userRow}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700' }}>{item.name} {item.role === 'admin' ? ' (Admin)' : ''}</Text>
        <Text style={{ color: '#555' }}>{item.email || item.phone}</Text>
        <Text style={{ color: '#999', fontSize: 12 }}>{item.isActive ? 'Active' : 'Disabled'}</Text>
      </View>

      <TouchableOpacity style={styles.smallBtn} onPress={() => handleToggleActive(item)}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>{item.isActive ? 'Disable' : 'Enable'}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.smallBtn, { backgroundColor: '#D32F2F', marginLeft: 8 }]} onPress={() => handleDeleteUser(item)}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>Disable</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🛠 Bảng điều khiển Admin</Text>
      {user && <Text style={styles.text}>Xin chào, {user.name}</Text>}

      {/* STAT CARDS */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{stats ? stats.users.riders : '—'}</Text>
          <Text style={styles.statLabel}>Riders</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{stats ? stats.users.drivers : '—'}</Text>
          <Text style={styles.statLabel}>Drivers</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{stats ? stats.trips.total : '—'}</Text>
          <Text style={styles.statLabel}>Trips</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', marginTop: 12, marginBottom: 8, alignItems: 'center' }}>
        <TextInput
          placeholder="Tìm kiếm theo tên / email / phone"
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={() => fetchUsers({ page: 1, search })}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Tìm</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>
        {loading ? (
          <ActivityIndicator size="large" color="#043915" />
        ) : (
          <FlatList
            data={usersRes.users}
            keyExtractor={(i) => String(i._id)}
            renderItem={renderUser}
            ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          />
        )}
      </View>

      <TouchableOpacity style={styles.fab} onPress={() => setShowCreate(true)}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>Tạo user</Text>
      </TouchableOpacity>

      {/* CREATE MODAL */}
      <Modal visible={showCreate} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={{ fontSize: 16, fontWeight: '700', marginBottom: 8 }}>Tạo người dùng mới</Text>
            <TextInput placeholder="Tên" value={newUser.name} onChangeText={(t) => setNewUser({ ...newUser, name: t })} style={styles.input} />
            <TextInput placeholder="Phone" value={newUser.phone} onChangeText={(t) => setNewUser({ ...newUser, phone: t })} style={styles.input} />
            <TextInput placeholder="Email" value={newUser.email} onChangeText={(t) => setNewUser({ ...newUser, email: t })} style={styles.input} />
            <TextInput placeholder="Mật khẩu" value={newUser.password} onChangeText={(t) => setNewUser({ ...newUser, password: t })} secureTextEntry style={styles.input} />
            <TextInput placeholder="Role (rider|driver|merchant|admin)" value={newUser.role} onChangeText={(t) => setNewUser({ ...newUser, role: t })} style={styles.input} />

            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={handleCreateUser}>
                <Text style={{ color: '#fff', fontWeight: '700' }}>Tạo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.cancelBtn, { flex: 1, marginLeft: 8 }]} onPress={() => setShowCreate(false)}>
                <Text style={{ color: '#D32F2F', fontWeight: '700' }}>Hủy</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#F8F9F4' },
  title: { fontSize: 22, fontWeight: '800', marginBottom: 6 },
  text: { fontSize: 14, color: '#333' },
  statsRow: { flexDirection: 'row', marginTop: 12 },
  statCard: { flex: 1, backgroundColor: '#fff', padding: 12, marginRight: 8, borderRadius: 10 },
  statNum: { fontSize: 20, fontWeight: '800', color: '#043915' },
  statLabel: { color: '#666', marginTop: 4 },
  searchInput: { flex: 1, backgroundColor: '#fff', padding: 10, borderRadius: 8, marginRight: 8 },
  primaryBtn: { backgroundColor: '#4C763B', padding: 10, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cancelBtn: { backgroundColor: '#fff', padding: 10, borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#E0E0E0' },
  userRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 8 },
  smallBtn: { backgroundColor: '#FFB300', padding: 8, borderRadius: 8 },

  fab: { position: 'absolute', right: 16, bottom: 16, backgroundColor: '#4C763B', padding: 12, borderRadius: 10 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: '90%', backgroundColor: '#fff', padding: 16, borderRadius: 12 },
  input: { backgroundColor: '#F3F6F3', padding: 10, borderRadius: 8, marginTop: 8 },
});
