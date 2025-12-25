// mobile-app/screens/RegisterScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { registerUser /*, loginWithGoogle */ } from '../services/api';

const ROLES = [
  { key: 'rider', label: 'Khách đặt xe' },
  { key: 'driver', label: 'Tài xế' },
  // Note: Admin cannot be self-registered for security reasons. Admins must be created by existing admin or via server.
];

export default function RegisterScreen({ navigation }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState('rider');
  const [loading, setLoading] = useState(false);

  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [serverError, setServerError] = useState('');

  const validatePhone = (value) => {
    const phoneRegex = /^\d{9,11}$/;
    if (!value) return 'Vui lòng nhập số điện thoại';
    if (!phoneRegex.test(value)) return 'Số điện thoại không hợp lệ (9–11 số)';
    return '';
  };

  const validatePassword = (value) => {
    if (!value) return 'Vui lòng nhập mật khẩu';
    if (value.length < 6) return 'Mật khẩu phải từ 6 ký tự trở lên';
    return '';
  };

  const handleRegister = async () => {
    const nErr = !name ? 'Vui lòng nhập họ tên' : '';
    const pErr = validatePhone(phone);
    const pwErr = validatePassword(password);

    setNameError(nErr);
    setPhoneError(pErr);
    setPasswordError(pwErr);
    setServerError('');

    if (nErr || pErr || pwErr) return;

    try {
      setLoading(true);
      const res = await registerUser({
        name,
        phone,
        email,
        password,
        role: selectedRole,
      });

      const createdRole = res.user?.role || selectedRole;

      // If user attempted to register as admin, backend won't allow it and will fallback to 'rider'
      if (selectedRole === 'admin' && createdRole !== 'admin') {
        Alert.alert(
          'Thành công',
          `Tạo tài khoản thành công nhưng vai trò được đặt là '${createdRole}'.\nLưu ý: tài khoản Admin không thể tự đăng ký. Hãy liên hệ quản trị viên để cấp quyền Admin.`
        );
      } else {
        Alert.alert('Thành công', `Đăng ký tài khoản ${createdRole} thành công, hãy đăng nhập`);
      }

      navigation.navigate('Login');
    } catch (err) {
      const msg = err.message || '';
      setServerError(msg);

      // backend trả "Số điện thoại đã được sử dụng"
      if (msg.includes('Số điện thoại') || msg.includes('số điện thoại')) {
        setPhoneError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = () => {
    Alert.alert(
      'Đăng ký/Đăng nhập bằng Google',
      'Cần cấu hình Google OAuth + backend /api/auth/google để dùng chức năng này.'
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <Text style={styles.title}>📝 Tạo tài khoản</Text>
        <Text style={styles.subtitle}>Chọn loại tài khoản phù hợp với bạn</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Loại tài khoản</Text>
        <View style={styles.roleContainer}>
          {ROLES.map((role) => {
            const isActive = selectedRole === role.key;
            return (
              <TouchableOpacity
                key={role.key}
                style={[styles.roleChip, isActive && styles.roleChipActive]}
                onPress={() => setSelectedRole(role.key)}
              >
                <Text
                  style={[
                    styles.roleChipText,
                    isActive && styles.roleChipTextActive,
                  ]}
                >
                  {role.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={{ fontSize: 12, color: '#777', marginTop: 6 }}>
          Lưu ý: Tài khoản Admin không thể tự đăng ký; liên hệ quản trị viên để cấp quyền Admin.
        </Text>

        <Text style={styles.label}>Họ tên</Text>
        <TextInput
          style={[styles.input, nameError && styles.inputError]}
          placeholder="Nhập họ tên"
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (nameError) setNameError('');
            if (serverError) setServerError('');
          }}
          placeholderTextColor="#9e9e9e"
        />
        {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}

        <Text style={styles.label}>Số điện thoại</Text>
        <TextInput
          style={[styles.input, phoneError && styles.inputError]}
          placeholder="Nhập số điện thoại"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={(text) => {
            setPhone(text);
            if (phoneError) setPhoneError('');
            if (serverError) setServerError('');
          }}
          placeholderTextColor="#9e9e9e"
        />
        {phoneError ? <Text style={styles.errorText}>{phoneError}</Text> : null}

        <Text style={styles.label}>Email (không bắt buộc)</Text>
        <TextInput
          style={styles.input}
          placeholder="Nhập email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          placeholderTextColor="#9e9e9e"
        />

        <Text style={styles.label}>Mật khẩu</Text>
        <TextInput
          style={[styles.input, passwordError && styles.inputError]}
          placeholder="Nhập mật khẩu"
          secureTextEntry
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            if (passwordError) setPasswordError('');
            if (serverError) setServerError('');
          }}
          placeholderTextColor="#9e9e9e"
        />
        {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}

        {serverError ? (
          <Text style={[styles.errorText, { textAlign: 'center', marginTop: 4 }]}>
            {serverError}
          </Text>
        ) : null}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleRegister}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Đang xử lý...' : 'Đăng ký'}
          </Text>
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>hoặc</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={styles.googleButton}
          onPress={handleGoogleRegister}
        >
          <View style={styles.googleIconWrapper}>
            <Text style={styles.googleG}>G</Text>
          </View>
          <Text style={styles.googleButtonText}>Đăng ký / Đăng nhập bằng Google</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkContainer}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.linkText}>Đã có tài khoản? Quay lại đăng nhập</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const PRIMARY = '#1e88e5';
const PRIMARY_DARK = '#1565c0';
const BG = '#f5f7fb';
const ERROR = '#e53935';

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 16,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: PRIMARY_DARK,
    marginBottom: 4,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#757575',
    textAlign: 'center',
  },
  card: {
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  label: {
    fontSize: 14,
    color: '#424242',
    marginBottom: 6,
    marginTop: 10,
  },
  roleContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  roleChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    backgroundColor: '#fafafa',
  },
  roleChipActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  roleChipText: {
    fontSize: 13,
    color: '#424242',
  },
  roleChipTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#fafafa',
  },
  inputError: { borderColor: ERROR },
  errorText: {
    fontSize: 12,
    color: ERROR,
    marginTop: 4,
  },
  button: {
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 18,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  dividerRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e0e0e0',
  },
  dividerText: {
    marginHorizontal: 8,
    fontSize: 12,
    color: '#9e9e9e',
  },
  googleButton: {
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  googleIconWrapper: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  googleG: {
    fontSize: 16,
    fontWeight: '700',
    color: '#4285F4',
  },
  googleButtonText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#424242',
  },
  linkContainer: {
    marginTop: 16,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 14,
    color: '#616161',
  },
});
