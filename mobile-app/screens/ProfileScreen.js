import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { updateUserProfile, deleteMyAccount } from "../services/api";

export default function ProfileScreen({ route, navigation }) {
  // Fallback an toàn nếu lỡ không truyền params
  const { user = {}, token = "" } = route.params || {};

  const [name, setName] = useState(user.name || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [email, setEmail] = useState(user.email || "");
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert("Lỗi", "Tên không được để trống");
      return;
    }
    if (!phone.trim()) {
      Alert.alert("Lỗi", "Số điện thoại không hợp lệ");
      return;
    }

    try {
      setLoading(true);
      await updateUserProfile({ name, phone, email }, token);

      Alert.alert("Thành công", "Đã cập nhật thông tin cá nhân", [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      Alert.alert("Lỗi", err.message || "Không thể cập nhật thông tin");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Đăng xuất", "Bạn có chắc chắn muốn đăng xuất?", [
      {
        text: "Đăng xuất",
        style: "destructive",
        onPress: () => navigation.replace("Login"),
      },
      { text: "Hủy" },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Xóa tài khoản",
      "Bạn có chắc chắn muốn xóa tài khoản? Hành động này sẽ vô hiệu hóa tài khoản và bạn sẽ không thể đăng nhập nữa.",
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await deleteMyAccount(token);
              Alert.alert('Đã xóa', 'Tài khoản đã bị vô hiệu hóa', [
                { text: 'OK', onPress: () => navigation.replace('Login') },
              ]);
            } catch (err) {
              Alert.alert('Lỗi', err.message || 'Không thể xóa tài khoản');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const goAdmin = () => {
    if (user && user.role === 'admin') {
      navigation.navigate('AdminDashboard', { user, token });
    } else {
      Alert.alert('Không có quyền', 'Chỉ admin mới có thể truy cập trang này');
    }
  };

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={26} color="#043915" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Hồ sơ cá nhân</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Avatar */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>
              {name ? name[0].toUpperCase() : "U"}
            </Text>
          </View>
          <Text style={styles.userName}>{name || "Người dùng"}</Text>
        </View>

        {/* Form */}
        <View style={styles.form}>
          <Text style={styles.inputLabel}>Họ và tên</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Nhập họ tên"
          />

          <Text style={styles.inputLabel}>Số điện thoại</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="Nhập số điện thoại"
          />

          <Text style={styles.inputLabel}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="Nhập email"
          />

          <TouchableOpacity
            style={[styles.saveBtn, loading && { opacity: 0.6 }]}
            onPress={handleSave}
            disabled={loading}
          >
            <Text style={styles.saveBtnText}>
              {loading ? "Đang lưu..." : "Lưu thay đổi"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={20} color="#D32F2F" />
            <Text style={styles.logoutText}>Đăng xuất</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.deleteBtn]} onPress={handleDeleteAccount} disabled={loading}>
            <Ionicons name="trash-outline" size={18} color="#fff" />
            <Text style={styles.deleteText}>Xóa tài khoản</Text>
          </TouchableOpacity>

          {user.role === 'admin' && (
            <TouchableOpacity style={[styles.saveBtn, { marginTop: 12 }]} onPress={goAdmin}>
              <Text style={styles.saveBtnText}>Mở Admin Dashboard</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8F9F4" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 50,
    paddingBottom: 12,
    paddingHorizontal: 16,
    backgroundColor: "#CEE3B3",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#043915",
    marginLeft: 12,
  },
  avatarSection: {
    alignItems: "center",
    marginTop: 30,
  },
  avatarCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: "#FFFD8F",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#FFF3C0",
  },
  avatarText: {
    fontSize: 40,
    fontWeight: "700",
    color: "#043915",
  },
  userName: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: "700",
    color: "#043915",
  },
  form: {
    marginTop: 30,
    paddingHorizontal: 20,
  },
  inputLabel: {
    fontSize: 13,
    color: "#666",
    marginBottom: 4,
  },
  input: {
    backgroundColor: "#fff",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#ddd",
    fontSize: 14,
  },
  saveBtn: {
    backgroundColor: "#4C763B",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
  },
  saveBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    paddingVertical: 12,
  },
  logoutText: {
    color: "#D32F2F",
    fontWeight: "600",
    fontSize: 15,
    marginLeft: 6,
  },
  deleteBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    backgroundColor: '#D32F2F',
    paddingVertical: 12,
    borderRadius: 10,
  },
  deleteText: {
    color: '#fff',
    fontWeight: '700',
    marginLeft: 8,
  },
});
