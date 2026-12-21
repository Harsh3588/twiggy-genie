import { getCityCoordinates } from '../utils/normalize';

const EARTH_RADIUS_KM = 6371;
/** Multiplier converting straight-line (Haversine) distance to realistic urban road distance. */
const ROAD_DISTANCE_FACTOR = 1.3;
/** Average delivery partner speed in km/h for intra-city orders. */
const AVG_RIDER_SPEED_KMH = 22;
/** Fixed pickup & handoff buffer in minutes. */
const HANDOFF_BUFFER_MINUTES = 4;
/** Minimum travel time in minutes for very close orders. */
const MIN_TRAVEL_MINUTES = 5;

export interface EtaBreakdown {
  prepMinutes: number;
  distanceKm: number;
  travelMinutes: number;
  etaMinutes: number;
  userLat: number;
  userLng: number;
  usedCityCentroidFallback: boolean;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Deterministic great-circle distance in kilometers using the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Resolves user coordinates from explicit profile lat/lng, falling back to
 * the restaurant city's centroid or user city's centroid.
 */
export function resolveUserCoordinates(params: {
  userLat?: number | null;
  userLng?: number | null;
  userCity?: string | null;
  restaurantLat: number;
  restaurantLng: number;
  restaurantCity: string;
}): { lat: number; lng: number; usedFallback: boolean } {
  if (
    typeof params.userLat === 'number' &&
    Number.isFinite(params.userLat) &&
    typeof params.userLng === 'number' &&
    Number.isFinite(params.userLng)
  ) {
    return { lat: params.userLat, lng: params.userLng, usedFallback: false };
  }

  if (params.userCity) {
    const centroid = getCityCoordinates(params.userCity);
    if (centroid) {
      return { lat: centroid.lat, lng: centroid.lng, usedFallback: true };
    }
  }

  const restCityCentroid = getCityCoordinates(params.restaurantCity);
  if (restCityCentroid) {
    return { lat: restCityCentroid.lat, lng: restCityCentroid.lng, usedFallback: true };
  }

  return { lat: params.restaurantLat, lng: params.restaurantLng, usedFallback: true };
}

/**
 * Calculates delivery ETA deterministically as:
 *   ETA = prep_minutes + travel_minutes
 * where:
 *   road_distance_km = haversine_km * 1.3
 *   travel_minutes   = max(5, round(road_distance_km * (60 / 22) + 4))
 */
export function calculateDeliveryEta(params: {
  prepMinutes: number;
  restaurantLat: number;
  restaurantLng: number;
  restaurantCity: string;
  userLat?: number | null;
  userLng?: number | null;
  userCity?: string | null;
}): EtaBreakdown {
  const userCoords = resolveUserCoordinates(params);
  const straightKm = haversineDistanceKm(
    params.restaurantLat,
    params.restaurantLng,
    userCoords.lat,
    userCoords.lng
  );
  const roadKm = straightKm * ROAD_DISTANCE_FACTOR;
  const travelMinutes = Math.max(
    MIN_TRAVEL_MINUTES,
    Math.round(roadKm * (60 / AVG_RIDER_SPEED_KMH) + HANDOFF_BUFFER_MINUTES)
  );
  const prepMinutes = Math.max(0, Math.round(params.prepMinutes));
  const etaMinutes = prepMinutes + travelMinutes;

  return {
    prepMinutes,
    distanceKm: Number(roadKm.toFixed(2)),
    travelMinutes,
    etaMinutes,
    userLat: userCoords.lat,
    userLng: userCoords.lng,
    usedCityCentroidFallback: userCoords.usedFallback,
  };
}
