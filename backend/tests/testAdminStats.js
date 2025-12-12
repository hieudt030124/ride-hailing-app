// Simple manual test for Admin stats endpoint
// Usage: set ADMIN_TOKEN env var and run `node tests/testAdminStats.js`

const fetch = require('node-fetch');
const API = process.env.API_URL || 'http://localhost:4000';
const token = process.env.ADMIN_TOKEN;

if (!token) {
  console.error('Please set ADMIN_TOKEN in env');
  process.exit(1);
}

(async () => {
  try {
    const res = await fetch(`${API}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    console.log('Status:', res.status);
    console.log('Body:', JSON.stringify(json, null, 2));
  } catch (err) {
    console.error('Error:', err.message);
  }
})();
