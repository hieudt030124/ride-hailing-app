// mobile-app/screens/HomeScreen.js
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

export default function HomeScreen({ route, navigation }) {
  const { user, token } = route.params || {};

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🚕 Trang chính</Text>

      {user ? (
        <>
          <Text style={styles.text}>Tên: {user.name}</Text>
          <Text style={styles.text}>SĐT: {user.phone}</Text>
          <Text style={styles.text}>Vai trò: {user.role}</Text>
          <Text style={styles.text}>Token: {token?.slice(0, 25)}...</Text>
        </>
      ) : (
        <Text style={styles.text}>Không có thông tin user (có thể chưa login)</Text>
      )}

      <TouchableOpacity
        style={styles.button}
        onPress={() => navigation.navigate('Login')}
      >
        <Text style={styles.buttonText}>Đăng xuất / Đổi tài khoản</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: 'bold', marginBottom: 24, textAlign: 'center' },
  text: { fontSize: 16, marginBottom: 8 },
  button: {
    marginTop: 24,
    backgroundColor: '#e53935',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: 'bold' },
});
