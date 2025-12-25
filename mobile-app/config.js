import Constants from 'expo-constants';

// Mobile app config with fallbacks.
// Prefer to set extra.API_URL and extra.SOCKET_URL in app.json for Expo or apply an env var in CI.
const manifest = Constants.manifest || {};
const extra = manifest.extra || {};

export const API_URL =
  extra.API_URL || process.env.API_URL || 'http://192.168.50.220:4000';

export const SOCKET_URL =
  extra.SOCKET_URL || process.env.SOCKET_URL || 'http://192.168.50.220:4000';

export default {
  API_URL,
  SOCKET_URL,
};
