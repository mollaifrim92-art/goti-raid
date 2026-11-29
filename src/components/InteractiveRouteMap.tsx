import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Maximize2, Navigation } from 'lucide-react';
import { CustomLocation, Driver, RideStatus, VehicleType, Zone } from '../types';
import {
  buildCurvedRoutePoints,
  getDriverMapPosition,
  getPointLatLng,
  getVehicleMarkerStyle,
  getZoneCenter,
  haversineDistanceKm,
  interpolateRoutePoint,
  LatLngTuple,
} from '../utils/narailGeo';

interface InteractiveRouteMapProps {
  zone: Zone | undefined;
  allZones?: Zone[];
  customLocations?: CustomLocation[];
  pickup: string;
  dropoff: string;
  pickupCoords?: LatLngTuple | null;
  dropoffCoords?: LatLngTuple | null;
  distanceKm: number;
  rideStatus?: RideStatus;
  vehicleType?: VehicleType;
  onlineDrivers?: Driver[];
  selectionMode?: 'pickup' | 'dropoff';
  onSelectPoint?: (pointNameBn: string) => void;
  compact?: boolean;
}

function createLandmarkMarkerElement(
  label: string,
  role: 'pickup' | 'dropoff' | 'point'
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.transform = 'translate(-50%, -50%)';
  wrap.style.pointerEvents = 'auto';

  const pin = document.createElement('div');
  pin.style.display = 'flex';
  pin.style.alignItems = 'center';
  pin.style.justifyContent = 'center';
  pin.style.borderRadius = '9999px';
  pin.style.fontWeight = '800';
  pin.style.boxShadow = '0 2px 6px rgba(15, 23, 42, 0.28)';

  if (role === 'pickup') {
    pin.style.width = '24px';
    pin.style.height = '24px';
    pin.style.backgroundColor = '#059669';
    pin.style.border = '2px solid #FFFFFF';
    pin.style.color = '#FFFFFF';
    pin.style.fontSize = '11px';
    pin.textContent = 'P';
  } else if (role === 'dropoff') {
    pin.style.width = '24px';
    pin.style.height = '24px';
    pin.style.backgroundColor = '#E11D48';
    pin.style.border = '2px solid #FFFFFF';
    pin.style.color = '#FFFFFF';
    pin.style.fontSize = '11px';
    pin.textContent = 'D';
  } else {
    pin.style.width = '14px';
    pin.style.height = '14px';
    pin.style.backgroundColor = '#FFFFFF';
    pin.style.border = '2px solid #475569';
  }

  const tag = document.createElement('span');
  tag.textContent = label.length > 26 ? `${label.slice(0, 24)}…` : label;
  tag.style.marginTop = '2px';
  tag.style.padding = '1px 5px';
  tag.style.borderRadius = '6px';
  tag.style.fontSize = '10px';
  tag.style.lineHeight = '1.2';
  tag.style.fontWeight = role === 'point' ? '600' : '700';
  tag.style.whiteSpace = 'nowrap';
  tag.style.boxShadow = '0 1px 3px rgba(15, 23, 42, 0.14)';

  if (role === 'pickup') {
    tag.style.backgroundColor = '#ECFDF5';
    tag.style.color = '#065F46';
    tag.style.border = '1px solid #A7F3D0';
  } else if (role === 'dropoff') {
    tag.style.backgroundColor = '#FFF1F2';
    tag.style.color = '#9F1239';
    tag.style.border = '1px solid #FECDD3';
  } else {
    tag.style.backgroundColor = 'rgba(255, 255, 255, 0.92)';
    tag.style.color = '#334155';
    tag.style.border = '1px solid #E2E8F0';
  }

  wrap.appendChild(pin);
  wrap.appendChild(tag);
  return wrap;
}

function appendSvgPathNodes(svg: SVGSVGElement, pathMarkup: string) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg">${pathMarkup}</svg>`,
      'image/svg+xml'
    );
    const parsedRoot = doc.documentElement;
    if (parsedRoot && parsedRoot.nodeName === 'svg') {
      Array.from(parsedRoot.childNodes).forEach((node) => {
        svg.appendChild(document.importNode(node, true));
      });
    }
  } catch {
    // Ignore malformed SVG markup
  }
}

function createDriverMarkerElement(driver: Driver): HTMLElement {
  const style = getVehicleMarkerStyle(driver.vehicleType);
  const isAmb = driver.vehicleType === 'এ্যাম্বুলেন্স';

  const badge = document.createElement('div');
  badge.style.display = 'inline-flex';
  badge.style.alignItems = 'center';
  badge.style.gap = '4px';
  badge.style.padding = '3px 7px';
  badge.style.borderRadius = '9999px';
  badge.style.backgroundColor = style.bgHex;
  badge.style.border = `1.5px solid ${style.borderHex}`;
  badge.style.color = style.textHex;
  badge.style.boxShadow = isAmb
    ? '0 0 0 3px rgba(225, 29, 72, 0.2), 0 3px 8px rgba(15, 23, 42, 0.25)'
    : '0 2px 6px rgba(15, 23, 42, 0.22)';
  badge.style.transform = 'translate(-50%, -50%)';
  badge.style.whiteSpace = 'nowrap';
  badge.style.cursor = 'pointer';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  appendSvgPathNodes(svg, style.svgPath);

  const text = document.createElement('span');
  text.textContent = style.shortLabelBn;
  text.style.fontSize = '10px';
  text.style.fontWeight = '700';
  text.style.lineHeight = '1';

  badge.appendChild(svg);
  badge.appendChild(text);
  return badge;
}

function createDriverPopupNode(driver: Driver): HTMLElement {
  const style = getVehicleMarkerStyle(driver.vehicleType);
  const box = document.createElement('div');
  box.style.minWidth = '155px';
  box.style.fontFamily = 'inherit';

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.style.justifyContent = 'space-between';
  header.style.gap = '6px';
  header.style.marginBottom = '4px';

  const typeBadge = document.createElement('span');
  typeBadge.textContent = driver.vehicleType;
  typeBadge.style.fontSize = '10px';
  typeBadge.style.fontWeight = '700';
  typeBadge.style.padding = '2px 6px';
  typeBadge.style.borderRadius = '6px';
  typeBadge.style.backgroundColor = style.bgHex;
  typeBadge.style.color = style.textHex;

  const statusDot = document.createElement('span');
  statusDot.textContent = 'অনলাইন';
  statusDot.style.fontSize = '10px';
  statusDot.style.fontWeight = '700';
  statusDot.style.color = '#059669';

  header.appendChild(typeBadge);
  header.appendChild(statusDot);

  const nameEl = document.createElement('div');
  nameEl.textContent = driver.name;
  nameEl.style.fontSize = '12px';
  nameEl.style.fontWeight = '700';
  nameEl.style.color = '#0F172A';

  const plateEl = document.createElement('div');
  plateEl.textContent = driver.vehicleNumber;
  plateEl.style.fontSize = '11px';
  plateEl.style.color = '#475569';
  plateEl.style.marginBottom = '6px';

  box.appendChild(header);
  box.appendChild(nameEl);
  box.appendChild(plateEl);

  const safeTel = driver.phone.replace(/[^0-9+]/g, '');
  if (safeTel) {
    const callLink = document.createElement('a');
    callLink.href = `tel:${safeTel}`;
    callLink.textContent = `কল করুন: ${driver.phone}`;
    callLink.style.display = 'inline-block';
    callLink.style.padding = '4px 9px';
    callLink.style.borderRadius = '8px';
    callLink.style.backgroundColor =
      driver.vehicleType === 'এ্যাম্বুলেন্স' ? '#E11D48' : '#059669';
    callLink.style.color = '#FFFFFF';
    callLink.style.fontSize = '11px';
    callLink.style.fontWeight = '700';
    callLink.style.textDecoration = 'none';
    box.appendChild(callLink);
  }

  return box;
}

function createActiveTripVehicleElement(vehicleType: VehicleType): HTMLElement {
  const style = getVehicleMarkerStyle(vehicleType);
  const wrap = document.createElement('div');
  wrap.style.display = 'inline-flex';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '4px';
  wrap.style.padding = '4px 8px';
  wrap.style.borderRadius = '9999px';
  wrap.style.backgroundColor = '#0F172A';
  wrap.style.border = '2px solid #FFFFFF';
  wrap.style.color = '#34D399';
  wrap.style.boxShadow = '0 4px 12px rgba(15, 23, 42, 0.35)';
  wrap.style.transform = 'translate(-50%, -50%)';
  wrap.style.whiteSpace = 'nowrap';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  appendSvgPathNodes(svg, style.svgPath);

  const text = document.createElement('span');
  text.textContent = style.shortLabelBn;
  text.style.fontSize = '10px';
  text.style.fontWeight = '800';
  text.style.color = '#FFFFFF';

  wrap.appendChild(svg);
  wrap.appendChild(text);
  return wrap;
}

function createUserGpsElement(): HTMLElement {
  const container = document.createElement('div');
  container.style.position = 'relative';
  container.style.width = '24px';
  container.style.height = '24px';
  container.style.transform = 'translate(-50%, -50%)';
  container.style.display = 'flex';
  container.style.alignItems = 'center';
  container.style.justifyContent = 'center';

  const pulse = document.createElement('div');
  pulse.className = 'goti-gps-pulse';
  pulse.style.position = 'absolute';
  pulse.style.width = '18px';
  pulse.style.height = '18px';
  pulse.style.borderRadius = '9999px';
  pulse.style.backgroundColor = 'rgba(37, 99, 235, 0.35)';

  const dot = document.createElement('div');
  dot.style.position = 'relative';
  dot.style.width = '13px';
  dot.style.height = '13px';
  dot.style.borderRadius = '9999px';
  dot.style.backgroundColor = '#2563EB';
  dot.style.border = '2.5px solid #FFFFFF';
  dot.style.boxShadow = '0 2px 6px rgba(37, 99, 235, 0.5)';

  container.appendChild(pulse);
  container.appendChild(dot);
  return container;
}

export const InteractiveRouteMap: React.FC<InteractiveRouteMapProps> = ({
  zone,
  allZones = [],
  customLocations = [],
  pickup,
  dropoff,
  pickupCoords = null,
  dropoffCoords = null,
  distanceKm,
  rideStatus,
  vehicleType = 'মটরবাইক',
  onlineDrivers = [],
  selectionMode,
  onSelectPoint,
  compact = false,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const driversLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectPointRef = useRef(onSelectPoint);

  onSelectPointRef.current = onSelectPoint;

  const [userGps, setUserGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(
    null
  );
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'active' | 'denied'>('idle');
  const [gpsNotice, setGpsNotice] = useState<string>('');

  const points = useMemo(() => zone?.points || [], [zone]);

  const resolvedP1 = useMemo(() => {
    const local = points.find((p) => p.nameBn === pickup);
    if (local && zone) return { zone, point: local, inCurrentZone: true };
    for (const z of allZones) {
      const m = z.points.find((p) => p.nameBn === pickup);
      if (m) return { zone: z, point: m, inCurrentZone: z.id === zone?.id };
    }
    return null;
  }, [points, zone, allZones, pickup]);

  const resolvedP2 = useMemo(() => {
    const local = points.find((p) => p.nameBn === dropoff);
    if (local && zone) return { zone, point: local, inCurrentZone: true };
    for (const z of allZones) {
      const m = z.points.find((p) => p.nameBn === dropoff);
      if (m) return { zone: z, point: m, inCurrentZone: z.id === zone?.id };
    }
    return null;
  }, [points, zone, allZones, dropoff]);

  const customP1 = useMemo(() => {
    const clean = pickup.trim().toLowerCase();
    if (!clean) return null;
    return (
      customLocations.find(
        (l) =>
          l.active &&
          typeof l.lat === 'number' &&
          typeof l.lng === 'number' &&
          (l.nameBn.trim().toLowerCase() === clean ||
            (l.nameEn || '').trim().toLowerCase() === clean)
      ) || null
    );
  }, [customLocations, pickup]);

  const customP2 = useMemo(() => {
    const clean = dropoff.trim().toLowerCase();
    if (!clean) return null;
    return (
      customLocations.find(
        (l) =>
          l.active &&
          typeof l.lat === 'number' &&
          typeof l.lng === 'number' &&
          (l.nameBn.trim().toLowerCase() === clean ||
            (l.nameEn || '').trim().toLowerCase() === clean)
      ) || null
    );
  }, [customLocations, dropoff]);

  const zoneCenter = useMemo(() => getZoneCenter(zone), [zone]);

  const p1LatLng: LatLngTuple | null = useMemo(() => {
    if (pickupCoords) return pickupCoords;
    if (customP1 && typeof customP1.lat === 'number' && typeof customP1.lng === 'number') {
      return [customP1.lat, customP1.lng];
    }
    if (resolvedP1) return getPointLatLng(resolvedP1.zone, resolvedP1.point);
    return null;
  }, [pickupCoords, customP1, resolvedP1]);

  const p2LatLng: LatLngTuple | null = useMemo(() => {
    if (dropoffCoords) return dropoffCoords;
    if (customP2 && typeof customP2.lat === 'number' && typeof customP2.lng === 'number') {
      return [customP2.lat, customP2.lng];
    }
    if (resolvedP2) return getPointLatLng(resolvedP2.zone, resolvedP2.point);
    return null;
  }, [dropoffCoords, customP2, resolvedP2]);

  const hasDistinctRoute = Boolean(
    p1LatLng &&
      p2LatLng &&
      pickup.trim() !== '' &&
      dropoff.trim() !== '' &&
      pickup.trim() !== dropoff.trim() &&
      (Math.abs(p1LatLng[0] - p2LatLng[0]) > 0.0001 ||
        Math.abs(p1LatLng[1] - p2LatLng[1]) > 0.0001)
  );

  // Sync displayed distance with geodesic Haversine distance when points exist
  const effectiveDistanceKm = useMemo(() => {
    if (distanceKm > 0) return distanceKm;
    if (hasDistinctRoute && p1LatLng && p2LatLng) {
      return haversineDistanceKm(p1LatLng, p2LatLng);
    }
    return 0;
  }, [distanceKm, hasDistinctRoute, p1LatLng, p2LatLng]);

  const etaMin =
    effectiveDistanceKm > 0 ? Math.max(4, Math.round(effectiveDistanceKm * 3.2)) : 0;

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const map = L.map(container, {
      center: zoneCenter,
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    L.control
      .attribution({ prefix: false, position: 'bottomleft' })
      .addAttribution('© OpenStreetMap')
      .addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    driversLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      routeLayerRef.current = null;
      driversLayerRef.current = null;
      gpsLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watch user live GPS location
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('denied');
      return;
    }

    let cancelled = false;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (cancelled) return;
        setUserGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setGpsStatus('active');
        setGpsNotice('');
      },
      () => {
        if (cancelled) return;
        setGpsStatus('denied');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 15000,
        timeout: 10000,
      }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Render live user GPS marker
  useEffect(() => {
    const layer = gpsLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!userGps) return;
    const pos: LatLngTuple = [userGps.lat, userGps.lng];

    L.circle(pos, {
      radius: Math.min(Math.max(userGps.accuracy, 25), 250),
      color: '#2563EB',
      weight: 1,
      opacity: 0.35,
      fillColor: '#3B82F6',
      fillOpacity: 0.12,
    }).addTo(layer);

    const gpsPopup = document.createElement('div');
    gpsPopup.textContent = 'আপনার লাইভ GPS লোকেশন';
    gpsPopup.style.fontSize = '11px';
    gpsPopup.style.fontWeight = '700';
    gpsPopup.style.color = '#1E3A8A';

    L.marker(pos, {
      icon: L.divIcon({
        className: 'goti-leaflet-icon',
        html: createUserGpsElement(),
        iconSize: [24, 24],
        iconAnchor: [0, 0],
      }),
      zIndexOffset: 600,
    })
      .bindPopup(gpsPopup)
      .addTo(layer);
  }, [userGps]);

  // Render nearby online riders' markers
  useEffect(() => {
    const layer = driversLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const anchor = p1LatLng || zoneCenter;
    onlineDrivers.forEach((driver, index) => {
      const pos = getDriverMapPosition(driver, index, anchor);
      const marker = L.marker(pos, {
        icon: L.divIcon({
          className: 'goti-leaflet-icon',
          html: createDriverMarkerElement(driver),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        zIndexOffset: driver.vehicleType === 'এ্যাম্বুলেন্স' ? 450 : 300,
      });
      marker.bindPopup(createDriverPopupNode(driver));
      marker.addTo(layer);
    });
  }, [onlineDrivers, p1LatLng, zoneCenter]);

  // Render union landmarks, pickup/dropoff pins (GPS / OSM / Admin / Union), curved route polyline, and moving trip vehicle
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints: LatLngTuple[] = [];

    if (hasDistinctRoute && p1LatLng && p2LatLng) {
      const curvePts = buildCurvedRoutePoints(p1LatLng, p2LatLng, 18);

      L.polyline(curvePts, {
        color: '#064E3B',
        weight: 6,
        opacity: 0.3,
        lineCap: 'round',
      }).addTo(layer);

      L.polyline(curvePts, {
        color: '#059669',
        weight: 4,
        opacity: 0.95,
        dashArray: rideStatus === 'searching' ? '8 6' : undefined,
        lineCap: 'round',
      }).addTo(layer);
    }

    let renderedPickupMarker = false;
    let renderedDropoffMarker = false;

    // Landmark pins for all points in the active union
    points.forEach((pt) => {
      const latLng = getPointLatLng(zone, pt);
      boundsPoints.push(latLng);
      const isPickup = !pickupCoords && pt.nameBn === pickup;
      const isDropoff = !dropoffCoords && pt.nameBn === dropoff;
      if (isPickup) renderedPickupMarker = true;
      if (isDropoff) renderedDropoffMarker = true;

      const role: 'pickup' | 'dropoff' | 'point' = isPickup
        ? 'pickup'
        : isDropoff
          ? 'dropoff'
          : 'point';

      const marker = L.marker(latLng, {
        icon: L.divIcon({
          className: 'goti-leaflet-icon',
          html: createLandmarkMarkerElement(pt.nameBn, role),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        zIndexOffset: isPickup || isDropoff ? 500 : 200,
      });

      marker.on('click', () => {
        if (onSelectPointRef.current) {
          onSelectPointRef.current(pt.nameBn);
        }
      });

      marker.addTo(layer);
    });

    // Render Pickup pin if it came from GPS / OSM / Admin Custom Location / cross-union
    if (p1LatLng && pickup && !renderedPickupMarker) {
      boundsPoints.push(p1LatLng);
      L.marker(p1LatLng, {
        icon: L.divIcon({
          className: 'goti-leaflet-icon',
          html: createLandmarkMarkerElement(pickup, 'pickup'),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        zIndexOffset: 540,
      }).addTo(layer);
    }

    // Render Dropoff pin if it came from GPS / OSM / Admin Custom Location / cross-union
    if (p2LatLng && dropoff && !renderedDropoffMarker) {
      boundsPoints.push(p2LatLng);
      L.marker(p2LatLng, {
        icon: L.divIcon({
          className: 'goti-leaflet-icon',
          html: createLandmarkMarkerElement(dropoff, 'dropoff'),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        zIndexOffset: 540,
      }).addTo(layer);
    }

    // Live trip vehicle position along route
    const progressT =
      rideStatus === 'accepted'
        ? 0.16
        : rideStatus === 'arrived'
          ? 0.05
          : rideStatus === 'on_trip'
            ? 0.62
            : rideStatus === 'completed'
              ? 1
              : null;

    if (progressT !== null && hasDistinctRoute && p1LatLng && p2LatLng) {
      const livePos = interpolateRoutePoint(p1LatLng, p2LatLng, progressT);
      L.marker(livePos, {
        icon: L.divIcon({
          className: 'goti-leaflet-icon',
          html: createActiveTripVehicleElement(vehicleType),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        zIndexOffset: 700,
      }).addTo(layer);
    }

    // Fit map view cleanly around active route or union landmarks
    if (hasDistinctRoute && p1LatLng && p2LatLng) {
      map.fitBounds(L.latLngBounds([p1LatLng, p2LatLng]), {
        padding: [42, 42],
        maxZoom: 15,
        animate: true,
      });
    } else if (boundsPoints.length > 0) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [34, 34],
        maxZoom: 14,
        animate: true,
      });
    } else {
      map.setView(zoneCenter, 14);
    }
  }, [
    zone,
    points,
    pickup,
    dropoff,
    pickupCoords,
    dropoffCoords,
    p1LatLng,
    p2LatLng,
    hasDistinctRoute,
    rideStatus,
    vehicleType,
    zoneCenter,
  ]);

  function handleLocateUser() {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userGps) {
      map.setView([userGps.lat, userGps.lng], 15, { animate: true });
      setGpsNotice('');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice('ব্রাউজারে GPS সুবিধা নেই');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setUserGps(next);
        setGpsStatus('active');
        setGpsNotice('');
        map.setView([next.lat, next.lng], 15, { animate: true });
      },
      () => {
        setGpsStatus('denied');
        setGpsNotice('GPS লোকেশন অনুমতি চালু করুন');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function handleFitRoute() {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (hasDistinctRoute && p1LatLng && p2LatLng) {
      map.fitBounds(L.latLngBounds([p1LatLng, p2LatLng]), {
        padding: [42, 42],
        maxZoom: 15,
        animate: true,
      });
    } else {
      map.setView(zoneCenter, 14, { animate: true });
    }
  }

  return (
    <div
      className={`relative isolate w-full overflow-hidden rounded-2xl border border-emerald-200/90 bg-slate-100 ${
        compact ? 'h-52' : 'h-64'
      }`}
    >
      {/* Top Map Header Overlay */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-[400] flex items-center justify-between gap-2 pointer-events-none">
        <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 backdrop-blur-sm border border-slate-200/90 px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-xs">
          <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="truncate max-w-[160px]">
            {zone ? `${zone.nameBn} (${zone.upazila || 'নড়াইল'})` : 'নড়াইল ম্যাপ'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {onlineDrivers.length > 0 && (
            <div className="rounded-lg bg-white/95 backdrop-blur-sm border border-emerald-200 px-2 py-1 text-[10px] font-bold text-emerald-800 shadow-xs font-mono-nums">
              {onlineDrivers.length} রাইডার
            </div>
          )}
          {effectiveDistanceKm > 0 && (
            <div className="rounded-lg bg-emerald-700 text-white px-2.5 py-1 text-xs font-semibold font-mono-nums shadow-xs">
              {effectiveDistanceKm.toFixed(1)} কিমি · ~{etaMin} মি.
            </div>
          )}
        </div>
      </div>

      {/* Real Interactive Leaflet + OpenStreetMap Canvas */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Map Controls: Locate GPS & Refit Route */}
      <div
        className={`absolute right-2.5 z-[400] flex flex-col gap-1.5 ${
          onSelectPoint && selectionMode ? 'bottom-11' : 'bottom-2.5'
        }`}
      >
        <button
          type="button"
          onClick={handleLocateUser}
          title="আমার লাইভ GPS লোকেশন"
          className={`w-8 h-8 rounded-lg border shadow-xs flex items-center justify-center transition-colors cursor-pointer ${
            gpsStatus === 'active'
              ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
              : 'bg-white/95 text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Crosshair className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleFitRoute}
          title="রুট দেখুন"
          className="w-8 h-8 rounded-lg bg-white/95 hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Optional GPS Notice */}
      {gpsNotice && (
        <div
          className={`absolute left-2.5 z-[400] rounded-lg bg-slate-900/85 text-white px-2.5 py-1 text-[10px] font-medium pointer-events-none ${
            onSelectPoint && selectionMode ? 'bottom-11' : 'bottom-7'
          }`}
        >
          {gpsNotice}
        </div>
      )}

      {/* Bottom Helper Hint when selecting points */}
      {onSelectPoint && selectionMode && (
        <div className="absolute bottom-2 left-2.5 right-2.5 z-[400] flex items-center justify-between text-[11px] bg-white/95 backdrop-blur-sm border border-slate-200/90 rounded-lg px-2.5 py-1 text-slate-600 pointer-events-none shadow-xs">
          <span>
            ম্যাপে ট্যাপ করে{' '}
            <strong className={selectionMode === 'pickup' ? 'text-emerald-700' : 'text-rose-700'}>
              {selectionMode === 'pickup' ? 'পিকআপ স্থান' : 'গন্তব্য স্থান'}
            </strong>{' '}
            বাছাই করুন
          </span>
          <span className="font-mono-nums text-slate-500">P → D</span>
        </div>
      )}
    </div>
  );
};
