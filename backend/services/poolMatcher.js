// backend/services/poolMatcher.js
// Hỗ trợ thuật toán ghép chuyến (MVP heuristic)

const toRad = (deg) => (deg * Math.PI) / 180;
const R = 6371; // km

const haversine = (a, b) => {
  if (!a || !b) return 0;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const sinDlat = Math.sin(dLat / 2);
  const sinDlon = Math.sin(dLon / 2);
  const c =
    2 * Math.atan2(Math.sqrt(sinDlat * sinDlat + Math.cos(lat1) * Math.cos(lat2) * sinDlon * sinDlon), Math.sqrt(1 - (sinDlat * sinDlat + Math.cos(lat1) * Math.cos(lat2) * sinDlon * sinDlon)));
  return R * c;
};

const calculatePriceEstimate = (serviceType, distanceKm = 0) => {
  const type = serviceType || 'bike';
  const pricing = {
    bike: { baseFare: 5000, perKm: 10000 },
    car: { baseFare: 10000, perKm: 15000 },
    express: { baseFare: 8000, perKm: 12000 },
  };
  const rates = pricing[type] || pricing.bike;
  const rawPrice = rates.baseFare + distanceKm * rates.perKm;
  return Math.round(rawPrice / 1000) * 1000;
};

// Simple peak multiplier (MVP): 7-9 and 17-20 → 1.2x
const getPeakMultiplier = (now = new Date()) => {
  const h = now.getHours();
  if ((h >= 7 && h < 9) || (h >= 17 && h < 20)) return 1.2;
  return 1.0;
};

// Estimate additional distance (km) if passenger with pickup->dropoff is inserted
// into an existing trip whose route is from A -> B. Heuristic: A -> P -> D -> B - (A->B)
const estimateDetourKm = (trip, passenger) => {
  if (!trip.pickupCoords || !trip.dropoffCoords || !passenger.pickupCoords || !passenger.dropoffCoords) return Infinity;
  const A = trip.pickupCoords;
  const B = trip.dropoffCoords;
  const P = passenger.pickupCoords;
  const D = passenger.dropoffCoords;

  const routeWith = haversine(A, P) + haversine(P, D) + haversine(D, B);
  const routeOrig = haversine(A, B);
  return Math.max(0, parseFloat((routeWith - routeOrig).toFixed(2)));
};

// Compute per-passenger fare (split by distance share) and apply pool discount
const computeFareSplit = (trip, passengers, serviceType, options = {}) => {
  const poolDiscount = options.poolDiscount || 0.25; // 25% off baseline
  const peakMultiplier = getPeakMultiplier(options.now);

  // Compute distances per passenger (use haversine between their pickup and dropoff)
  const contributions = passengers.map((p) => {
    const d = p.pickupCoords && p.dropoffCoords ? parseFloat(haversine(p.pickupCoords, p.dropoffCoords).toFixed(2)) : 0;
    return { passenger: p, distanceKm: d };
  });

  const totalPassengerDistance = contributions.reduce((s, c) => s + c.distanceKm, 0) || 1;

  // Total trip distance approximation: between trip pickup/dropoff
  const totalTripDistance = trip.distanceKm || parseFloat(haversine(trip.pickupCoords, trip.dropoffCoords).toFixed(2));
  const totalFare = calculatePriceEstimate(serviceType, totalTripDistance) * peakMultiplier;

  // Each passenger pays proportional to their distance share of the trip * discount
  const breakdown = contributions.map((c) => {
    const share = c.distanceKm / totalPassengerDistance;
    const raw = Math.round((totalFare * share));
    const discounted = Math.round(raw * (1 - poolDiscount));
    return {
      passengerId: String(c.passenger.user || c.passenger._id || 'unknown'),
      distanceKm: c.distanceKm,
      raw,
      discounted,
    };
  });

  const totalDiscounted = breakdown.reduce((s, b) => s + b.discounted, 0);

  return {
    totalTripDistance,
    totalFare: Math.round(totalFare),
    breakdown,
    totalDiscounted,
    poolDiscount,
  };
};

// Find candidate pool trips for a requested passenger
const findMatchingPools = ({ pickupCoords, dropoffCoords, maxWaitMinutes = 5, serviceType = 'car' }, poolTrips = []) => {
  const now = new Date();
  const passenger = { pickupCoords, dropoffCoords };

  const candidates = poolTrips
    .filter((t) => t.isPool)
    .filter((t) => !['completed', 'cancelled'].includes(t.status))
    .filter((t) => (t.serviceType || 'car') === serviceType)
    .filter((t) => {
      // check wait time: only consider trips created within maxWaitMinutes
      const ageMin = (now - new Date(t.createdAt)) / 60000;
      return ageMin <= maxWaitMinutes;
    })
    .map((t) => {
      const detour = estimateDetourKm(t, passenger);
      const seatsTaken = Array.isArray(t.passengers) ? t.passengers.filter((p) => p.status !== 'cancelled').length : 0;
      const seatsLeft = (t.maxPassengers || 1) - seatsTaken;
      return { trip: t, detourKm: detour, seatsLeft };
    })
    .filter((c) => c.seatsLeft > 0)
    .filter((c) => c.detourKm <= Math.max(5, (c.trip.distanceKm || 0) * 0.3)) // threshold: <=5km or <=30% of original
    .sort((a, b) => a.detourKm - b.detourKm);

  return candidates;
};

module.exports = {
  haversine,
  estimateDetourKm,
  computeFareSplit,
  findMatchingPools,
  calculatePriceEstimate,
};
