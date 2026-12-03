import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Check, Loader2, LocateFixed, MapPin, PlusCircle, Search, X } from 'lucide-react';
import { CustomLocation, Zone } from '../types';
import {
  detectBrowserGps,
  reverseGeocodeNominatim,
  searchOsmLocations,
} from '../utils/geocodingUtils';
import {
  GMP_ATTRIBUTION_IDS,
  HAS_GOOGLE_MAPS_API_KEY,
  isGoogleMapsQuotaError,
  triggerGoogleMapsQuotaExceeded,
} from '../utils/googleMapsConfig';
import { getPointLatLng, getZoneCenter } from '../utils/narailGeo';
import { scoreBilingualLocationMatch } from '../utils/locationSearch';
import { sanitizeText } from '../utils/securityUtils';

export interface LocationSuggestion {
  key: string;
  nameBn: string;
  nameEn: string;
  searchKeywords?: string;
  upazila?: string;
  subtitle?: string;
  zone?: Zone;
  lat?: number;
  lng?: number;
  source: 'admin' | 'union' | 'google' | 'osm';
  placePrediction?: google.maps.places.PlacePrediction;
  isCurrentZone: boolean;
}

interface LocationAutocompleteInputProps {
  roleLabel: string;
  placeholder: string;
  dotColorClass: string;
  value: string;
  otherValue?: string;
  otherRoleLabel?: string;
  zones: Zone[];
  currentZone?: Zone;
  customLocations?: CustomLocation[];
  enableGpsButton?: boolean;
  onSelect: (option: {
    nameBn: string;
    nameEn: string;
    zone?: Zone;
    lat?: number;
    lng?: number;
  }) => void;
}

export const LocationAutocompleteInput: React.FC<LocationAutocompleteInputProps> = ({
  roleLabel,
  placeholder,
  dotColorClass,
  value,
  otherValue,
  otherRoleLabel = 'অন্য পয়েন্ট',
  zones,
  currentZone,
  customLocations = [],
  enableGpsButton = false,
  onSelect,
}) => {
  const placesLib = useMapsLibrary('places');

  const [isOpen, setIsOpen] = useState(false);
  const [hasTyped, setHasTyped] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [remoteResults, setRemoteResults] = useState<LocationSuggestion[]>([]);
  const [remoteSearching, setRemoteSearching] = useState(false);
  const [selectingPlace, setSelectingPlace] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const requestSeqRef = useRef(0);

  // Sync external value changes (e.g. map click or swap button) when not actively editing
  useEffect(() => {
    if (!isOpen) {
      setQuery(value);
      setHasTyped(false);
    }
  }, [value, isOpen]);

  // Close dropdown on outside click / touch
  useEffect(() => {
    function handleOutside(ev: MouseEvent | TouchEvent) {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setIsOpen(false);
        setQuery(value);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [value]);

  const biasCenter = useMemo(() => {
    const [lat, lng] = getZoneCenter(currentZone);
    return { lat, lng };
  }, [currentZone]);

  // Debounced Places API (New) AutocompleteSuggestion with session tokens (falls back to Nominatim if Places lib unavailable)
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !hasTyped || trimmed.length < 2) {
      setRemoteResults([]);
      setRemoteSearching(false);
      return;
    }

    const requestId = ++requestSeqRef.current;
    const controller = new AbortController();
    setRemoteSearching(true);

    const timer = setTimeout(async () => {
      try {
        if (HAS_GOOGLE_MAPS_API_KEY && placesLib) {
          const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
          if (!sessionTokenRef.current) {
            sessionTokenRef.current = new AutocompleteSessionToken();
          }

          const { suggestions: googleSuggestions } =
            await AutocompleteSuggestion.fetchAutocompleteSuggestions({
              input: trimmed,
              sessionToken: sessionTokenRef.current,
              includedRegionCodes: ['bd'],
              language: 'bn',
              region: 'BD',
              origin: biasCenter,
              locationBias: { center: biasCenter, radius: 45000 },
              internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
            });

          if (controller.signal.aborted || requestId !== requestSeqRef.current) return;

          const mapped: LocationSuggestion[] = [];
          for (const item of googleSuggestions || []) {
            const pred = item.placePrediction;
            if (!pred) continue;
            const mainText = sanitizeText(pred.mainText?.text || pred.text.text || '', 110);
            if (!mainText) continue;
            const secondary = sanitizeText(pred.secondaryText?.text || 'Google Maps', 120);
            mapped.push({
              key: `gplace:${pred.placeId}`,
              nameBn: mainText,
              nameEn: mainText,
              subtitle: secondary,
              source: 'google',
              placePrediction: pred,
              isCurrentZone: false,
            });
          }
          setRemoteResults(mapped);
          return;
        }

        // Fallback when Google Maps Places API key is not configured
        const osmRows = await searchOsmLocations(trimmed, controller.signal);
        if (!controller.signal.aborted && requestId === requestSeqRef.current) {
          setRemoteResults(
            osmRows.map((r) => ({
              key: r.id,
              nameBn: r.nameBn,
              nameEn: r.nameEn,
              subtitle: r.subtitle,
              lat: r.lat,
              lng: r.lng,
              source: 'osm',
              isCurrentZone: false,
            }))
          );
        }
      } catch (err) {
        if (isGoogleMapsQuotaError(err)) {
          triggerGoogleMapsQuotaExceeded();
        }
        if (!controller.signal.aborted && requestId === requestSeqRef.current) {
          setRemoteResults([]);
        }
      } finally {
        if (!controller.signal.aborted && requestId === requestSeqRef.current) {
          setRemoteSearching(false);
        }
      }
    }, 420);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, hasTyped, placesLib, biasCenter]);

  // Combine Admin custom locations + active union landmarks
  const localOptions = useMemo<LocationSuggestion[]>(() => {
    const list: LocationSuggestion[] = [];
    const seen = new Set<string>();

    // 1. Admin-added active custom stands first
    for (const loc of customLocations) {
      if (!loc.active) continue;
      const dedupeKey = loc.nameBn.trim().toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      list.push({
        key: `admin:${loc.id}`,
        nameBn: loc.nameBn,
        nameEn: loc.nameEn || loc.nameBn,
        searchKeywords:
          loc.searchKeywords ||
          [loc.nameBn, loc.nameEn, loc.upazila, loc.district, loc.landmarkNote]
            .filter(Boolean)
            .join(', '),
        upazila: loc.upazila,
        subtitle: [loc.upazila, loc.district, loc.landmarkNote].filter(Boolean).join(' · '),
        lat: loc.lat,
        lng: loc.lng,
        source: 'admin',
        isCurrentZone: Boolean(currentZone?.upazila && loc.upazila === currentZone.upazila),
      });
    }

    // 2. Current union points
    if (currentZone) {
      for (const pt of currentZone.points) {
        const dedupeKey = `${currentZone.id}:${pt.id}`;
        seen.add(dedupeKey);
        const [lat, lng] = getPointLatLng(currentZone, pt);
        list.push({
          key: dedupeKey,
          nameBn: pt.nameBn,
          nameEn: pt.nameEn,
          upazila: currentZone.upazila,
          subtitle: `${currentZone.nameBn} (${currentZone.upazila || 'নড়াইল'})`,
          zone: currentZone,
          lat,
          lng,
          source: 'union',
          isCurrentZone: true,
        });
      }
    }

    // 3. Remaining active unions across Narail
    for (const z of zones) {
      if (currentZone && z.id === currentZone.id) continue;
      for (const pt of z.points) {
        const dedupeKey = `${z.id}:${pt.id}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const [lat, lng] = getPointLatLng(z, pt);
        list.push({
          key: dedupeKey,
          nameBn: pt.nameBn,
          nameEn: pt.nameEn,
          upazila: z.upazila,
          subtitle: `${z.nameBn} (${z.upazila || 'নড়াইল'})`,
          zone: z,
          lat,
          lng,
          source: 'union',
          isCurrentZone: false,
        });
      }
    }

    return list;
  }, [customLocations, zones, currentZone]);

  // Instant ranked bilingual suggestions merging Local/Admin + Google Places API (New)
  const suggestions = useMemo<LocationSuggestion[]>(() => {
    const trimmed = query.trim();
    const q = trimmed.toLowerCase();

    let rankedLocal: LocationSuggestion[];
    if (!q || !hasTyped) {
      rankedLocal = localOptions.slice(0, 20);
    } else {
      const scored: { item: LocationSuggestion; score: number }[] = [];
      for (const item of localOptions) {
        let score = scoreBilingualLocationMatch(trimmed, {
          nameBn: item.nameBn,
          nameEn: item.nameEn,
          searchKeywords: item.searchKeywords,
          subtitle: item.subtitle,
          zoneBn: item.zone?.nameBn,
          zoneEn: item.zone?.nameEn,
          upazila: item.upazila || item.zone?.upazila,
        });

        if (score > 0) {
          if (item.source === 'admin') score += 28;
          if (item.isCurrentZone) score += 20;
          scored.push({ item, score });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      rankedLocal = scored.slice(0, 20).map((s) => s.item);
    }

    if (!hasTyped || remoteResults.length === 0) {
      return rankedLocal;
    }

    const existingNames = new Set(rankedLocal.map((x) => x.nameBn.trim().toLowerCase()));
    const filteredRemote = remoteResults.filter(
      (r) => !existingNames.has(r.nameBn.trim().toLowerCase())
    );

    return [...rankedLocal, ...filteredRemote].slice(0, 24);
  }, [localOptions, remoteResults, query, hasTyped]);

  const trimmedQuery = query.trim();
  const hasExactMatch = useMemo(
    () =>
      Boolean(trimmedQuery) &&
      suggestions.some(
        (o) =>
          o.nameBn.toLowerCase() === trimmedQuery.toLowerCase() ||
          o.nameEn.toLowerCase() === trimmedQuery.toLowerCase()
      ),
    [suggestions, trimmedQuery]
  );

  useEffect(() => {
    setHighlightIdx(0);
  }, [suggestions.length, trimmedQuery]);

  const selectedMeta = useMemo(() => {
    if (!value) return null;
    return localOptions.find((o) => o.nameBn === value) || null;
  }, [localOptions, value]);

  function commitSelection(option: {
    nameBn: string;
    nameEn: string;
    zone?: Zone;
    lat?: number;
    lng?: number;
  }) {
    const safeBn = sanitizeText(option.nameBn, 120);
    const safeEn = sanitizeText(option.nameEn, 120);
    if (!safeBn) return;
    onSelect({
      nameBn: safeBn,
      nameEn: safeEn || safeBn,
      zone: option.zone,
      lat: option.lat,
      lng: option.lng,
    });
    setQuery(safeBn);
    setGpsError('');
    setIsOpen(false);
    inputRef.current?.blur();
  }

  async function handleSuggestionSelect(opt: LocationSuggestion) {
    if (opt.source === 'google' && opt.placePrediction && !selectingPlace) {
      setSelectingPlace(true);
      try {
        const place = opt.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        // Conclude session and reset token so the next search gets a fresh session token
        sessionTokenRef.current = null;
        const lat = place.location?.lat();
        const lng = place.location?.lng();
        const label = sanitizeText(
          place.displayName || opt.nameBn || place.formattedAddress || '',
          120
        );
        commitSelection({
          nameBn: label || opt.nameBn,
          nameEn: sanitizeText(place.formattedAddress || label || opt.nameEn, 120),
          lat: typeof lat === 'number' && Number.isFinite(lat) ? lat : opt.lat,
          lng: typeof lng === 'number' && Number.isFinite(lng) ? lng : opt.lng,
        });
      } catch (err) {
        sessionTokenRef.current = null;
        if (isGoogleMapsQuotaError(err)) {
          triggerGoogleMapsQuotaExceeded();
        }
        commitSelection(opt);
      } finally {
        setSelectingPlace(false);
      }
      return;
    }

    commitSelection(opt);
  }

  async function handleUseCurrentGps() {
    if (gpsLoading) return;
    setGpsError('');
    setGpsLoading(true);
    try {
      const coords = await detectBrowserGps();
      let addressLabel = '';

      if (HAS_GOOGLE_MAPS_API_KEY && placesLib?.Place) {
        try {
          const { places } = await placesLib.Place.searchNearby({
            fields: ['displayName', 'formattedAddress', 'location'],
            locationRestriction: {
              center: { lat: coords.lat, lng: coords.lng },
              radius: 500,
            },
            maxResultCount: 1,
            language: 'bn',
            region: 'BD',
            internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
          });
          const nearest = places?.[0];
          if (nearest) {
            addressLabel = sanitizeText(
              nearest.displayName || nearest.formattedAddress || '',
              115
            );
          }
        } catch (err) {
          if (isGoogleMapsQuotaError(err)) {
            triggerGoogleMapsQuotaExceeded();
          }
        }
      }

      if (!addressLabel && !HAS_GOOGLE_MAPS_API_KEY) {
        addressLabel = await reverseGeocodeNominatim(coords.lat, coords.lng);
      }

      if (!addressLabel) {
        addressLabel = `বর্তমান GPS অবস্থান (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;
      }

      commitSelection({
        nameBn: addressLabel,
        nameEn: addressLabel,
        lat: coords.lat,
        lng: coords.lng,
      });
    } catch (err) {
      setGpsError(
        err instanceof Error ? err.message : 'বর্তমান GPS লোকেশন শনাক্ত করা যায়নি।'
      );
    } finally {
      setGpsLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!isOpen) {
      if (e.key === 'ArrowDown') {
        setIsOpen(true);
      }
      return;
    }

    const totalItems = suggestions.length + (trimmedQuery && !hasExactMatch ? 1 : 0);
    if (totalItems === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev + 1) % totalItems);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev - 1 + totalItems) % totalItems);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightIdx < suggestions.length) {
        void handleSuggestionSelect(suggestions[highlightIdx]);
      } else if (trimmedQuery) {
        commitSelection({ nameBn: trimmedQuery, nameEn: trimmedQuery, zone: currentZone });
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setQuery(value);
      inputRef.current?.blur();
    }
  }

  return (
    <div ref={containerRef} className="space-y-1.5">
      {enableGpsButton && (
        <div className="pl-4">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleUseCurrentGps}
            className="w-full min-h-[42px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-70 text-emerald-800 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {gpsLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-700 shrink-0" />
            ) : (
              <LocateFixed className="w-4 h-4 text-emerald-700 shrink-0" />
            )}
            <span>
              {gpsLoading ? 'GPS লোকেশন শনাক্ত হচ্ছে...' : 'বর্তমান লোকেশন ব্যবহার করুন'}
            </span>
          </button>
          {gpsError && (
            <p className="mt-1 text-[11px] font-medium text-rose-600">{gpsError}</p>
          )}
        </div>
      )}

      <div className="relative flex items-center gap-2">
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColorClass}`} />

        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />

          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-autocomplete="list"
            value={query}
            onFocus={(e) => {
              setIsOpen(true);
              setHasTyped(false);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setHasTyped(true);
              if (!isOpen) setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={`w-full h-10 pl-8 pr-8 rounded-xl border text-xs font-medium text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              isOpen ? 'bg-white border-emerald-500' : 'bg-slate-50 border-slate-200'
            }`}
          />

          {(query || isOpen) && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setQuery('');
                setHasTyped(true);
                setIsOpen(true);
                inputRef.current?.focus();
              }}
              aria-label={`${roleLabel} পরিষ্কার করুন`}
              className="w-6 h-6 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {!isOpen && selectedMeta && !selectedMeta.isCurrentZone && selectedMeta.subtitle && (
            <div className="mt-0.5 pl-1 text-[10px] text-emerald-700 font-semibold truncate">
              {selectedMeta.subtitle}
            </div>
          )}

          {/* Instant Autocomplete Suggestions Dropdown */}
          {isOpen && (
            <div
              role="listbox"
              className="absolute left-0 right-0 top-[44px] z-40 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
            >
              <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] font-bold text-slate-500">
                <span>{roleLabel} · বাংলা বা ইংরেজিতে লিখুন</span>
                <span className="font-mono-nums flex items-center gap-1">
                  {(remoteSearching || selectingPlace) && (
                    <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                  )}
                  {suggestions.length} টি ফলাফল
                </span>
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                {suggestions.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-slate-500 text-center">
                    {remoteSearching
                      ? 'Google Maps ও স্থানীয় লোকেশন খোঁজা হচ্ছে...'
                      : 'কোনো নির্দিষ্ট বাজার বা স্থান পাওয়া যায়নি। নিচে ক্লিক করে কাস্টম নাম ব্যবহার করুন।'}
                  </div>
                ) : (
                  suggestions.map((opt, idx) => {
                    const isSelected = opt.nameBn === value;
                    const isOther = Boolean(otherValue && opt.nameBn === otherValue);
                    const isHighlighted = idx === highlightIdx;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          void handleSuggestionSelect(opt);
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isHighlighted
                            ? 'bg-emerald-50'
                            : isSelected
                              ? 'bg-emerald-50/60'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <MapPin
                            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                              opt.source === 'admin'
                                ? 'text-emerald-700'
                                : opt.source === 'google' || opt.source === 'osm'
                                  ? 'text-blue-600'
                                  : opt.isCurrentZone
                                    ? 'text-emerald-600'
                                    : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {opt.nameBn}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {opt.subtitle || opt.nameEn}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {opt.source === 'admin' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                              অ্যাডমিন স্ট্যান্ড
                            </span>
                          )}
                          {opt.source === 'google' && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[9px] font-bold">
                              Google Maps
                            </span>
                          )}
                          {opt.source === 'osm' && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[9px] font-bold">
                              Map Search
                            </span>
                          )}
                          {opt.source === 'union' && opt.isCurrentZone && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                              এই ইউনিয়ন
                            </span>
                          )}
                          {isOther && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-semibold">
                              {otherRoleLabel}
                            </span>
                          )}
                          {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                        </div>
                      </button>
                    );
                  })
                )}

                {trimmedQuery && !hasExactMatch && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitSelection({
                        nameBn: trimmedQuery,
                        nameEn: trimmedQuery,
                        zone: currentZone,
                      });
                    }}
                    className={`w-full px-3 py-2.5 text-left flex items-center gap-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer ${
                      highlightIdx === suggestions.length ? 'bg-emerald-50' : 'bg-white'
                    }`}
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">&ldquo;{trimmedQuery}&rdquo; ব্যবহার করুন</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
