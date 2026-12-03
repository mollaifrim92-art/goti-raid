import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  AdvancedMarkerAnchorPoint,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Polyline as FallbackPolyline,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Crosshair, Layers, Maximize2, Navigation } from 'lucide-react';
import { CustomLocation, Driver, RideStatus, VehicleType, Zone } from '../types';
import {
  GMP_ATTRIBUTION_IDS,
  GMP_MAP_ID,
  HAS_GOOGLE_MAPS_API_KEY,
  isGoogleMapsQuotaError,
  triggerGoogleMapsQuotaExceeded,
} from '../utils/googleMapsConfig';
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
import { safeTelHref } from '../utils/securityUtils';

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
  onRouteComputed?: (info: { distanceKm: number; etaMin: number }) => void;
  compact?: boolean;
}

interface ComputedRouteStats {
  distanceKm: number;
  etaMin: number;
}

function toLatLngLiteral(pos: LatLngTuple): google.maps.LatLngLiteral {
  return { lat: pos[0], lng: pos[1] };
}

interface DriverMarkerWithRefProps {
  driver: Driver;
  position: google.maps.LatLngLiteral;
  onSelect: (driver: Driver, marker: google.maps.marker.AdvancedMarkerElement) => void;
}

const DriverMarkerWithRef: React.FC<DriverMarkerWithRefProps> = ({
  driver,
  position,
  onSelect,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const style = getVehicleMarkerStyle(driver.vehicleType);
  const isAmb = driver.vehicleType === 'এ্যাম্বুলেন্স';

  return (
    <AdvancedMarker
      ref={markerRef}
      position={position}
      anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
      zIndex={isAmb ? 450 : 300}
      title={`${driver.name} (${driver.vehicleType})`}
      onClick={() => {
        if (marker) {
          onSelect(driver, marker);
        }
      }}
    >
      <div
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full whitespace-nowrap cursor-pointer select-none"
        style={{
          backgroundColor: style.bgHex,
          border: `1.5px solid ${style.borderHex}`,
          color: style.textHex,
          boxShadow: isAmb
            ? '0 0 0 3px rgba(225, 29, 72, 0.2), 0 3px 8px rgba(15, 23, 42, 0.25)'
            : '0 2px 6px rgba(15, 23, 42, 0.22)',
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="12"
          height="12"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: style.svgPath }}
        />
        <span className="text-[10px] font-bold leading-none">{style.shortLabelBn}</span>
      </div>
    </AdvancedMarker>
  );
};

interface GoogleRouteControllerProps {
  p1LatLng: LatLngTuple | null;
  p2LatLng: LatLngTuple | null;
  hasDistinctRoute: boolean;
  rideStatus?: RideStatus;
  boundsPoints: LatLngTuple[];
  zoneCenter: LatLngTuple;
  fitTrigger: number;
  userFocusPos: { lat: number; lng: number; seq: number } | null;
  onRouteResolved: (stats: ComputedRouteStats | null) => void;
}

const GoogleRouteController: React.FC<GoogleRouteControllerProps> = ({
  p1LatLng,
  p2LatLng,
  hasDistinctRoute,
  rideStatus,
  boundsPoints,
  zoneCenter,
  fitTrigger,
  userFocusPos,
  onRouteResolved,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const [fallbackCurve, setFallbackCurve] = useState<google.maps.LatLngLiteral[]>([]);
  const onRouteResolvedRef = useRef(onRouteResolved);
  onRouteResolvedRef.current = onRouteResolved;

  const fitMapToActiveView = useCallback(
    (routeViewport?: google.maps.LatLngBounds | null) => {
      if (!map) return;
      if (routeViewport) {
        map.fitBounds(routeViewport, 42);
        return;
      }
      if (hasDistinctRoute && p1LatLng && p2LatLng) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(toLatLngLiteral(p1LatLng));
        bounds.extend(toLatLngLiteral(p2LatLng));
        map.fitBounds(bounds, 46);
        return;
      }
      if (boundsPoints.length > 0) {
        const bounds = new google.maps.LatLngBounds();
        boundsPoints.forEach((pt) => bounds.extend(toLatLngLiteral(pt)));
        map.fitBounds(bounds, 36);
        return;
      }
      map.setCenter(toLatLngLiteral(zoneCenter));
      map.setZoom(14);
    },
    [map, hasDistinctRoute, p1LatLng, p2LatLng, boundsPoints, zoneCenter]
  );

  // Compute road route using modern Routes API SDK wrapper (Route.computeRoutes)
  useEffect(() => {
    polylinesRef.current.forEach((poly) => poly.setMap(null));
    polylinesRef.current = [];

    if (!map) return;

    if (!hasDistinctRoute || !p1LatLng || !p2LatLng) {
      setFallbackCurve([]);
      onRouteResolvedRef.current(null);
      fitMapToActiveView();
      return;
    }

    if (!routesLib) {
      setFallbackCurve(buildCurvedRoutePoints(p1LatLng, p2LatLng, 18).map(toLatLngLiteral));
      fitMapToActiveView();
      return;
    }

    let cancelled = false;
    setFallbackCurve([]);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin: toLatLngLiteral(p1LatLng),
      destination: toLatLngLiteral(p2LatLng),
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
    };

    routesLib.Route.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          setFallbackCurve(buildCurvedRoutePoints(p1LatLng, p2LatLng, 18).map(toLatLngLiteral));
          onRouteResolvedRef.current(null);
          fitMapToActiveView();
          return;
        }

        const created = primaryRoute.createPolylines();
        created.forEach((poly) => {
          poly.setOptions({
            strokeColor: '#059669',
            strokeOpacity: rideStatus === 'searching' ? 0.78 : 0.95,
            strokeWeight: 5,
          });
          poly.setMap(map);
        });
        polylinesRef.current = created;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 42);
        } else {
          fitMapToActiveView();
        }

        const distKm =
          typeof primaryRoute.distanceMeters === 'number' &&
          Number.isFinite(primaryRoute.distanceMeters) &&
          primaryRoute.distanceMeters > 0
            ? Math.max(1.0, Number((primaryRoute.distanceMeters / 1000).toFixed(1)))
            : null;
        const etaMin =
          typeof primaryRoute.durationMillis === 'number' &&
          Number.isFinite(primaryRoute.durationMillis) &&
          primaryRoute.durationMillis > 0
            ? Math.max(3, Math.round(primaryRoute.durationMillis / 60000))
            : null;

        if (distKm !== null) {
          onRouteResolvedRef.current({
            distanceKm: distKm,
            etaMin: etaMin ?? Math.max(4, Math.round(distKm * 3.2)),
          });
        } else {
          onRouteResolvedRef.current(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isGoogleMapsQuotaError(err)) {
          triggerGoogleMapsQuotaExceeded();
        }
        setFallbackCurve(buildCurvedRoutePoints(p1LatLng, p2LatLng, 18).map(toLatLngLiteral));
        onRouteResolvedRef.current(null);
        fitMapToActiveView();
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((poly) => poly.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routesLib, p1LatLng, p2LatLng, hasDistinctRoute, rideStatus, fitMapToActiveView]);

  // Refit map when user clicks fit button
  useEffect(() => {
    if (fitTrigger === 0) return;
    fitMapToActiveView();
  }, [fitTrigger, fitMapToActiveView]);

  // Pan to user GPS when requested
  useEffect(() => {
    if (!map || !userFocusPos) return;
    map.panTo({ lat: userFocusPos.lat, lng: userFocusPos.lng });
    map.setZoom(15);
  }, [map, userFocusPos]);

  if (fallbackCurve.length < 2) return null;

  return (
    <FallbackPolyline
      path={fallbackCurve}
      strokeColor="#059669"
      strokeOpacity={0.85}
      strokeWeight={4}
    />
  );
};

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
  onRouteComputed,
  compact = false,
}) => {
  const apiStatus = useApiLoadingStatus();
  const [userGps, setUserGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(
    null
  );
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'active' | 'denied'>('idle');
  const [gpsNotice, setGpsNotice] = useState<string>('');
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [fitTrigger, setFitTrigger] = useState(0);
  const [userFocusPos, setUserFocusPos] = useState<{ lat: number; lng: number; seq: number } | null>(
    null
  );
  const [computedStats, setComputedStats] = useState<ComputedRouteStats | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [selectedDriverMarker, setSelectedDriverMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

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

  const effectiveDistanceKm = useMemo(() => {
    if (computedStats && computedStats.distanceKm > 0) return computedStats.distanceKm;
    if (distanceKm > 0) return distanceKm;
    if (hasDistinctRoute && p1LatLng && p2LatLng) {
      return haversineDistanceKm(p1LatLng, p2LatLng);
    }
    return 0;
  }, [computedStats, distanceKm, hasDistinctRoute, p1LatLng, p2LatLng]);

  const etaMin =
    computedStats && computedStats.etaMin > 0
      ? computedStats.etaMin
      : effectiveDistanceKm > 0
        ? Math.max(4, Math.round(effectiveDistanceKm * 3.2))
        : 0;

  const handleRouteResolved = useCallback(
    (stats: ComputedRouteStats | null) => {
      setComputedStats(stats);
      if (stats && onRouteComputed) {
        onRouteComputed(stats);
      }
    },
    [onRouteComputed]
  );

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

  const landmarkMarkers = useMemo(() => {
    return points.map((pt) => {
      const latLng = getPointLatLng(zone, pt);
      const isPickup = !pickupCoords && pt.nameBn === pickup;
      const isDropoff = !dropoffCoords && pt.nameBn === dropoff;
      const role: 'pickup' | 'dropoff' | 'point' = isPickup
        ? 'pickup'
        : isDropoff
          ? 'dropoff'
          : 'point';
      return { pt, latLng, role, isPickup, isDropoff };
    });
  }, [points, zone, pickup, dropoff, pickupCoords, dropoffCoords]);

  const hasPickupLandmark = landmarkMarkers.some((m) => m.isPickup);
  const hasDropoffLandmark = landmarkMarkers.some((m) => m.isDropoff);

  const boundsPoints = useMemo(() => {
    const pts: LatLngTuple[] = landmarkMarkers.map((m) => m.latLng);
    if (p1LatLng && pickup && !hasPickupLandmark) pts.push(p1LatLng);
    if (p2LatLng && dropoff && !hasDropoffLandmark) pts.push(p2LatLng);
    return pts;
  }, [landmarkMarkers, p1LatLng, p2LatLng, pickup, dropoff, hasPickupLandmark, hasDropoffLandmark]);

  const activeTripVehiclePos = useMemo<LatLngTuple | null>(() => {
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

    if (progressT === null || !hasDistinctRoute || !p1LatLng || !p2LatLng) {
      return null;
    }
    return interpolateRoutePoint(p1LatLng, p2LatLng, progressT);
  }, [rideStatus, hasDistinctRoute, p1LatLng, p2LatLng]);

  function handleLocateUser() {
    if (userGps) {
      setUserFocusPos((prev) => ({
        lat: userGps.lat,
        lng: userGps.lng,
        seq: (prev?.seq || 0) + 1,
      }));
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
        setUserFocusPos((prev) => ({
          lat: next.lat,
          lng: next.lng,
          seq: (prev?.seq || 0) + 1,
        }));
      },
      () => {
        setGpsStatus('denied');
        setGpsNotice('GPS লোকেশন অনুমতি চালু করুন');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function handleFitRoute() {
    setFitTrigger((c) => c + 1);
  }

  const activeStyle = getVehicleMarkerStyle(vehicleType);
  const mapsUnavailable =
    !HAS_GOOGLE_MAPS_API_KEY ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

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
            {zone ? `${zone.nameBn} (${zone.upazila || 'নড়াইল'})` : 'নড়াইল Google Maps'}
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

      {/* Google Maps Platform Canvas */}
      {mapsUnavailable ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center bg-slate-100 text-slate-600 space-y-1.5">
          <Navigation className="w-6 h-6 text-emerald-700" />
          <div className="text-xs font-bold text-slate-800">
            {HAS_GOOGLE_MAPS_API_KEY
              ? 'Google Maps লোড করা যায়নি। নেটওয়ার্ক বা কোটা পরীক্ষা করুন।'
              : 'Google Maps সক্রিয় করতে VITE_GOOGLE_MAPS_API_KEY সেট করুন।'}
          </div>
          {effectiveDistanceKm > 0 && (
            <div className="text-[11px] font-mono-nums text-emerald-700 font-semibold">
              {pickup} → {dropoff} ({effectiveDistanceKm.toFixed(1)} কিমি)
            </div>
          )}
        </div>
      ) : (
        <GoogleMap
          mapId={GMP_MAP_ID}
          defaultCenter={toLatLngLiteral(zoneCenter)}
          defaultZoom={14}
          mapTypeId={mapType}
          gestureHandling="greedy"
          disableDefaultUI
          clickableIcons={false}
          internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
          style={{ width: '100%', height: '100%' }}
        >
          <GoogleRouteController
            p1LatLng={p1LatLng}
            p2LatLng={p2LatLng}
            hasDistinctRoute={hasDistinctRoute}
            rideStatus={rideStatus}
            boundsPoints={boundsPoints}
            zoneCenter={zoneCenter}
            fitTrigger={fitTrigger}
            userFocusPos={userFocusPos}
            onRouteResolved={handleRouteResolved}
          />

          {/* Union Landmark Markers */}
          {landmarkMarkers.map(({ pt, latLng, role }) => {
            const label = pt.nameBn.length > 26 ? `${pt.nameBn.slice(0, 24)}…` : pt.nameBn;
            return (
              <AdvancedMarker
                key={`${zone?.id || 'z'}:${pt.id}`}
                position={toLatLngLiteral(latLng)}
                anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
                zIndex={role === 'point' ? 200 : 500}
                title={pt.nameBn}
                onClick={() => onSelectPoint?.(pt.nameBn)}
              >
                <div className="flex flex-col items-center cursor-pointer select-none">
                  {role === 'pickup' ? (
                    <div className="w-6 h-6 rounded-full bg-emerald-600 border-2 border-white text-white text-[11px] font-extrabold flex items-center justify-center shadow-md">
                      P
                    </div>
                  ) : role === 'dropoff' ? (
                    <div className="w-6 h-6 rounded-full bg-rose-600 border-2 border-white text-white text-[11px] font-extrabold flex items-center justify-center shadow-md">
                      D
                    </div>
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-600 shadow-xs" />
                  )}
                  <span
                    className={`mt-0.5 px-1.5 py-0.5 rounded-md text-[10px] leading-tight whitespace-nowrap shadow-xs border ${
                      role === 'pickup'
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold'
                        : role === 'dropoff'
                          ? 'bg-rose-50 text-rose-900 border-rose-200 font-bold'
                          : 'bg-white/95 text-slate-700 border-slate-200 font-semibold'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              </AdvancedMarker>
            );
          })}

          {/* Pickup Pin when from GPS / Google Places / Admin Stand / Cross-Union */}
          {p1LatLng && pickup && !hasPickupLandmark && (
            <AdvancedMarker
              position={toLatLngLiteral(p1LatLng)}
              anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
              zIndex={540}
              title={pickup}
            >
              <div className="flex flex-col items-center select-none">
                <div className="w-6 h-6 rounded-full bg-emerald-600 border-2 border-white text-white text-[11px] font-extrabold flex items-center justify-center shadow-md">
                  P
                </div>
                <span className="mt-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-tight whitespace-nowrap bg-emerald-50 text-emerald-900 border border-emerald-200 shadow-xs">
                  {pickup.length > 26 ? `${pickup.slice(0, 24)}…` : pickup}
                </span>
              </div>
            </AdvancedMarker>
          )}

          {/* Dropoff Pin when from GPS / Google Places / Admin Stand / Cross-Union */}
          {p2LatLng && dropoff && !hasDropoffLandmark && (
            <AdvancedMarker
              position={toLatLngLiteral(p2LatLng)}
              anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
              zIndex={540}
              title={dropoff}
            >
              <div className="flex flex-col items-center select-none">
                <div className="w-6 h-6 rounded-full bg-rose-600 border-2 border-white text-white text-[11px] font-extrabold flex items-center justify-center shadow-md">
                  D
                </div>
                <span className="mt-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-tight whitespace-nowrap bg-rose-50 text-rose-900 border border-rose-200 shadow-xs">
                  {dropoff.length > 26 ? `${dropoff.slice(0, 24)}…` : dropoff}
                </span>
              </div>
            </AdvancedMarker>
          )}

          {/* Live User GPS Marker */}
          {userGps && (
            <AdvancedMarker
              position={{ lat: userGps.lat, lng: userGps.lng }}
              anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
              zIndex={600}
              title="আপনার লাইভ GPS লোকেশন"
            >
              <div className="relative w-6 h-6 flex items-center justify-center">
                <div className="goti-gps-pulse absolute w-5 h-5 rounded-full bg-blue-500/35" />
                <div className="relative w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-md" />
              </div>
            </AdvancedMarker>
          )}

          {/* Nearby Online Drivers */}
          {onlineDrivers.map((driver, index) => {
            const anchor = p1LatLng || zoneCenter;
            const pos = getDriverMapPosition(driver, index, anchor);
            return (
              <DriverMarkerWithRef
                key={driver.id}
                driver={driver}
                position={toLatLngLiteral(pos)}
                onSelect={(drv, markerEl) => {
                  setSelectedDriver(drv);
                  setSelectedDriverMarker(markerEl);
                }}
              />
            );
          })}

          {selectedDriver && selectedDriverMarker && (
            <InfoWindow
              anchor={selectedDriverMarker}
              onCloseClick={() => {
                setSelectedDriver(null);
                setSelectedDriverMarker(null);
              }}
            >
              <div className="min-w-[150px] space-y-1 text-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    {selectedDriver.vehicleType}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700">অনলাইন</span>
                </div>
                <div className="text-xs font-bold">{selectedDriver.name}</div>
                <div className="text-[11px] text-slate-600">{selectedDriver.vehicleNumber}</div>
                {selectedDriver.phone && (
                  <a
                    href={safeTelHref(selectedDriver.phone)}
                    className={`inline-block mt-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white ${
                      selectedDriver.vehicleType === 'এ্যাম্বুলেন্স'
                        ? 'bg-rose-600'
                        : 'bg-emerald-600'
                    }`}
                  >
                    কল করুন: {selectedDriver.phone}
                  </a>
                )}
              </div>
            </InfoWindow>
          )}

          {/* Active Trip Moving Vehicle Pin */}
          {activeTripVehiclePos && (
            <AdvancedMarker
              position={toLatLngLiteral(activeTripVehiclePos)}
              anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
              zIndex={700}
              title={`চলমান ${vehicleType}`}
            >
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 border-2 border-white text-emerald-400 shadow-lg whitespace-nowrap">
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: activeStyle.svgPath }}
                />
                <span className="text-[10px] font-extrabold text-white">
                  {activeStyle.shortLabelBn}
                </span>
              </div>
            </AdvancedMarker>
          )}
        </GoogleMap>
      )}

      {/* Map Controls: Map Type Toggle, Locate GPS & Refit Route */}
      {!mapsUnavailable && (
        <div
          className={`absolute right-2.5 z-[400] flex flex-col gap-1.5 ${
            onSelectPoint && selectionMode ? 'bottom-11' : 'bottom-2.5'
          }`}
        >
          <button
            type="button"
            onClick={() => setMapType((prev) => (prev === 'roadmap' ? 'satellite' : 'roadmap'))}
            title={mapType === 'roadmap' ? 'স্যাটেলাইট ভিউ' : 'রোড ম্যাপ ভিউ'}
            className={`w-8 h-8 rounded-lg border shadow-xs flex items-center justify-center transition-colors cursor-pointer ${
              mapType === 'satellite'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white/95 text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
          </button>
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
      )}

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
