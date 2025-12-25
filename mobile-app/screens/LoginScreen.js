// mobile-app/screens/LoginScreen.js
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
import { loginUser /*, loginWithGoogle */ } from '../services/api';

export default function LoginScreen({ navigation }) {
  // single input that accepts either phone or email
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const [identifierError, setIdentifierError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [serverError, setServerError] = useState('');

  const validateIdentifier = (value) => {
    if (!value) return 'Vui lòng nhập số điện thoại hoặc email';

    const phoneRegex = /^\d{9,11}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (phoneRegex.test(value) || emailRegex.test(value)) return '';
    return 'Số điện thoại hoặc email không hợp lệ';
  };

  const validatePassword = (value) => {
    if (!value) return 'Vui lòng nhập mật khẩu';
    if (value.length < 6) return 'Mật khẩu phải từ 6 ký tự trở lên';
    return '';
  };

  const handleLogin = async () => {
    const pErr = validateIdentifier(identifier);
    const pwErr = validatePassword(password);
    setIdentifierError(pErr);
    setPasswordError(pwErr);
    setServerError('');

    if (pErr || pwErr) return;

    try {
      setLoading(true);
      // send as phoneOrEmail so backend can resolve phone/email
      const res = await loginUser({ phoneOrEmail: identifier, password });
      const { user, token } = res;

      console.log('🔐 Login response user.role =', user?.role);

      const role = user.role;

      if (role === 'rider') {
        navigation.navigate('RiderHome', { user, token });
      } else if (role === 'driver') {
        navigation.navigate('DriverHome', { user, token });
      } else if (role === 'admin') {
        navigation.navigate('AdminDashboard', { user, token });
      } else {
        Alert.alert('Lỗi', 'Role không hợp lệ');
      }
    } catch (err) {
      // backend đang trả "Sai số điện thoại hoặc mật khẩu" hoặc email
      const msg = err.message || '';
      setServerError(msg);

      // Show field-specific errors when backend indicates phone/email or password problems
      if (msg.toLowerCase().includes('số điện thoại') || msg.toLowerCase().includes('số') || msg.toLowerCase().includes('email')) {
        setIdentifierError(msg);
      } else if (msg.includes('mật khẩu')) {
        setPasswordError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const goToRegister = () => {
    navigation.navigate('Register');
  };

  // Demo Google – tạm thời show Alert
  const handleGoogleLogin = async () => {
    Alert.alert(
      'Google Login',
      'Chức năng đăng nhập bằng Google cần cấu hình thêm backend (/api/auth/google).'
    );
    // Sau này:
    // 1. Dùng expo-auth-session để lấy idToken Google
    // 2. Gọi loginWithGoogle(idToken)
    // 3. Nhận về { user, token } giống login thường và điều hướng theo role
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <View style={styles.logoCircle}>
          <Text style={styles.logoText}>🚕</Text>
        </View>
        <Text style={styles.appName}>Ride Hailing</Text>
        <Text style={styles.subtitle}>Đăng nhập để tiếp tục chuyến đi của bạn</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Đăng nhập</Text>

        <Text style={styles.label}>Số điện thoại hoặc email</Text>
        <TextInput
          style={[styles.input, identifierError && styles.inputError]}
          placeholder="Nhập số điện thoại hoặc email"
          keyboardType="default"
          autoCapitalize="none"
          value={identifier}
          onChangeText={(text) => {
            setIdentifier(text);
            if (identifierError) setIdentifierError('');
            if (serverError) setServerError('');
          }}
          placeholderTextColor="#9e9e9e"
        />
        {identifierError ? <Text style={styles.errorText}>{identifierError}</Text> : null}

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
          onPress={handleLogin}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Đang xử lý...' : 'Đăng nhập'}
          </Text>
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>hoặc</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity style={styles.googleButton} onPress={handleGoogleLogin}>
          <View style={styles.googleIconWrapper}>
            <Text style={styles.googleG}>G</Text>
          </View>
          <Text style={styles.googleButtonText}>Tiếp tục với Google</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.linkContainer} onPress={goToRegister}>
          <Text style={styles.linkText}>
            Chưa có tài khoản?{' '}
            <Text style={styles.linkHighlight}>Đăng ký ngay</Text>
          </Text>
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
    alignItems: 'center',
    marginBottom: 24,
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#e3f2fd',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoText: { fontSize: 36 },
  appName: {
    fontSize: 24,
    fontWeight: '700',
    color: PRIMARY_DARK,
    marginBottom: 4,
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
    paddingVertical: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 12,
    color: '#212121',
    textAlign: 'center',
  },
  label: {
    fontSize: 14,
    color: '#424242',
    marginBottom: 6,
    marginTop: 10,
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
  inputError: {
    borderColor: ERROR,
  },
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
    marginTop: 20,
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
    marginTop: 18,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 14,
    color: '#616161',
  },
  linkHighlight: {
    color: PRIMARY,
    fontWeight: '600',
  },
});
