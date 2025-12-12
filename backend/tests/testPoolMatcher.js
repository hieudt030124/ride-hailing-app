// Simple tests for poolMatcher (run with `node tests/testPoolMatcher.js`)
const assert = require('assert');
const poolMatcher = require('../services/poolMatcher');

const trip = {
  pickupCoords: { latitude: 10.0, longitude: 106.0 },
  dropoffCoords: { latitude: 10.05, longitude: 106.05 },
  distanceKm: 8,
  isPool: true,
  passengers: [],
  maxPassengers: 3,
  createdAt: new Date(),
  serviceType: 'car',
};

const request = {
  pickupCoords: { latitude: 10.01, longitude: 106.01 },
  dropoffCoords: { latitude: 10.06, longitude: 106.06 },
  maxWaitMinutes: 10,
  serviceType: 'car',
};

const pools = [trip];

const candidates = poolMatcher.findMatchingPools(request, pools);
console.log('Candidates:', candidates);
assert(Array.isArray(candidates), 'Candidates should be array');
assert(candidates.length === 1, 'Should find at least one candidate');

const allPassengers = [{ pickupCoords: request.pickupCoords, dropoffCoords: request.dropoffCoords, user: 'u1' }];
const pricing = poolMatcher.computeFareSplit(trip, allPassengers, 'car');
console.log('Pricing:', pricing);
assert(pricing.breakdown && pricing.breakdown.length === 1, 'Pricing breakdown should include passenger');

console.log('All poolMatcher tests passed ✅');
