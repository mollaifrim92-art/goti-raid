import { Driver, VehicleType, Zone, ZonePoint } from '../types';

export type LatLngTuple = [number, number];

// Default center: Narail Town (নড়াইল শহর)
export const NARAIL_CENTER: LatLngTuple = [23.1656, 89.5067];

// Real GPS coordinates [latitude, longitude] for all 39 Union Parishads of Narail District
export const UNION_COORDINATES: Record<string, LatLngTuple> = {
  // ১. নড়াইল সদর উপজেলা (১৩টি ইউনিয়ন)
  narail_maizpara: [23.2265, 89.4385],
  narail_habkhali: [23.2185, 89.5045],
  narail_chandibarpur: [23.1485, 89.5485],
  narail_auria: [23.1535, 89.5155],
  narail_shahabad: [23.1955, 89.4725],
  narail_tularampur: [23.1665, 89.4485],
  narail_sheikhati: [23.1585, 89.3925],
  narail_kalora: [23.1085, 89.5025],
  narail_singasholpur: [23.0955, 89.4785],
  narail_bhadrabila: [23.1285, 89.5325],
  narail_banshgram: [23.1125, 89.4385],
  narail_bichhali: [23.0785, 89.4245],
  narail_mulia: [23.1325, 89.4885],

  // ২. লোহাগড়া উপজেলা (১২টি ইউনিয়ন)
  narail_naldi: [23.2255, 89.5585],
  narail_lahuria: [23.2685, 89.5885],
  narail_shalnagar: [23.2355, 89.6855],
  narail_noagram: [23.2085, 89.6685],
  narail_lakshmipasha: [23.1965, 89.6425],
  narail_joypur: [23.1845, 89.7085],
  narail_lohagara: [23.1785, 89.6465],
  narail_dighalia: [23.1255, 89.6385],
  narail_mallikpur: [23.1565, 89.6885],
  narail_kotakol: [23.1055, 89.6755],
  narail_itna: [23.2185, 89.6355],
  narail_kashipur: [23.2155, 89.6025],

  // ৩. কালিয়া উপজেলা (১৪টি ইউনিয়ন)
  narail_babra_hachla: [23.0825, 89.5985],
  narail_purulia: [23.0765, 89.5285],
  narail_hamidpur: [23.0125, 89.6855],
  narail_mauli: [23.0685, 89.6685],
  narail_salamabad: [23.0425, 89.6285],
  narail_khashial: [23.0855, 89.6485],
  narail_joynagar: [22.9925, 89.6555],
  narail_kalabaria: [22.9745, 89.6825],
  narail_baisona: [23.0055, 89.6255],
  narail_pahardanga: [22.9885, 89.5985],
  narail_perli: [23.0355, 89.5385],
  narail_chachuri: [23.0485, 89.5555],
  narail_baranal_iliachhabad: [23.0955, 89.6255],
  narail_panchgram: [23.0185, 89.5125],
};

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getZoneCenter(zone: Zone | undefined): LatLngTuple {
  if (!zone) return NARAIL_CENTER;
  if (UNION_COORDINATES[zone.id]) {
    return UNION_COORDINATES[zone.id];
  }
  // Fallback deterministic offset near Narail Town for admin-added custom zones
  const h = hashString(zone.id || zone.nameBn);
  const dLat = ((h % 100) - 50) * 0.0012;
  const dLng = (((h >> 4) % 100) - 50) * 0.0014;
  return [NARAIL_CENTER[0] + dLat, NARAIL_CENTER[1] + dLng];
}

export function getPointLatLng(zone: Zone | undefined, point: ZonePoint): LatLngTuple {
  const [centerLat, centerLng] = getZoneCenter(zone);
  // Convert normalized 0..100 zone layout coordinates into realistic ~2.5-6 km union spread
  const latOffset = ((50 - point.y) / 50) * 0.022;
  const lngOffset = ((point.x - 50) / 50) * 0.026;
  return [
    Number((centerLat + latOffset).toFixed(6)),
    Number((centerLng + lngOffset).toFixed(6)),
  ];
}

export function haversineDistanceKm(a: LatLngTuple, b: LatLngTuple): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * sinLng * sinLng;
  const straightKm = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  // Apply realistic 1.24x rural/semi-urban road-winding factor
  return Math.max(1.0, Number((straightKm * 1.24).toFixed(1)));
}

export function buildCurvedRoutePoints(
  start: LatLngTuple,
  end: LatLngTuple,
  steps = 16
): LatLngTuple[] {
  const midLat = (start[0] + end[0]) / 2 + (start[1] - end[1]) * 0.12;
  const midLng = (start[1] + end[1]) / 2 + (end[0] - start[0]) * 0.12;
  const pts: LatLngTuple[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lat = (1 - t) * (1 - t) * start[0] + 2 * (1 - t) * t * midLat + t * t * end[0];
    const lng = (1 - t) * (1 - t) * start[1] + 2 * (1 - t) * t * midLng + t * t * end[1];
    pts.push([lat, lng]);
  }
  return pts;
}

export function interpolateRoutePoint(
  start: LatLngTuple,
  end: LatLngTuple,
  t: number
): LatLngTuple {
  const midLat = (start[0] + end[0]) / 2 + (start[1] - end[1]) * 0.12;
  const midLng = (start[1] + end[1]) / 2 + (end[0] - start[0]) * 0.12;
  const clamped = Math.max(0, Math.min(1, t));
  const lat =
    (1 - clamped) * (1 - clamped) * start[0] +
    2 * (1 - clamped) * clamped * midLat +
    clamped * clamped * end[0];
  const lng =
    (1 - clamped) * (1 - clamped) * start[1] +
    2 * (1 - clamped) * clamped * midLng +
    clamped * clamped * end[1];
  return [lat, lng];
}

export function getDriverMapPosition(
  driver: Driver,
  index: number,
  anchor: LatLngTuple
): LatLngTuple {
  const seed = hashString(driver.id || driver.phone) + index * 137;
  const angle = ((seed % 360) * Math.PI) / 180;
  const radiusLat = 0.005 + ((seed % 11) / 11) * 0.011;
  const radiusLng = 0.006 + (((seed >> 3) % 11) / 11) * 0.013;
  return [
    anchor[0] + Math.sin(angle) * radiusLat,
    anchor[1] + Math.cos(angle) * radiusLng,
  ];
}

export interface VehicleMarkerStyle {
  shortLabelBn: string;
  shortLabelEn: string;
  bgHex: string;
  borderHex: string;
  textHex: string;
  svgPath: string;
}

export function getVehicleMarkerStyle(type: VehicleType): VehicleMarkerStyle {
  switch (type) {
    case 'ভ্যান':
      return {
        shortLabelBn: 'ভ্যান',
        shortLabelEn: 'Van',
        bgHex: '#FEF3C7',
        borderHex: '#D97706',
        textHex: '#92400E',
        svgPath:
          '<path d="M3 14h11v4H3zM14 14l4 0 2 2v2h-6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="6.5" cy="18.5" r="1.5" fill="currentColor"/><circle cx="17.5" cy="18.5" r="1.5" fill="currentColor"/>',
      };
    case 'ইজিবাইক':
      return {
        shortLabelBn: 'ইজিবাইক',
        shortLabelEn: 'Easybike',
        bgHex: '#CCFBF1',
        borderHex: '#0D9488',
        textHex: '#115E59',
        svgPath:
          '<path d="M5 9h12l2 4v5H4v-5l1-4zM6 9l1-3h8l1 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7" cy="18.5" r="1.5" fill="currentColor"/><circle cx="17" cy="18.5" r="1.5" fill="currentColor"/>',
      };
    case 'মটরবাইক':
      return {
        shortLabelBn: 'বাইক',
        shortLabelEn: 'Bike',
        bgHex: '#D1FAE5',
        borderHex: '#059669',
        textHex: '#065F46',
        svgPath:
          '<path d="M5 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm14 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 14l4-5h3l2 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
      };
    case 'প্রাইভেট কার':
      return {
        shortLabelBn: 'কার',
        shortLabelEn: 'Car',
        bgHex: '#E0E7FF',
        borderHex: '#4F46E5',
        textHex: '#312E81',
        svgPath:
          '<path d="M3 13l2-5h12l2 5v4H3v-4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="1.5" fill="currentColor"/><circle cx="17" cy="17.5" r="1.5" fill="currentColor"/>',
      };
    case 'এ্যাম্বুলেন্স':
      return {
        shortLabelBn: 'এ্যাম্বুলেন্স',
        shortLabelEn: 'Ambulance',
        bgHex: '#FFE4E6',
        borderHex: '#E11D48',
        textHex: '#9F1239',
        svgPath:
          '<path d="M2 10h12v7H2zM14 12h4l2 2.5V17h-6zM8 11.5v4M6 13.5h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="1.5" fill="currentColor"/><circle cx="17" cy="18" r="1.5" fill="currentColor"/>',
      };
  }
}
