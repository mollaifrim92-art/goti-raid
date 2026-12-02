import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, LocateFixed, MapPin, PlusCircle, Search, X } from 'lucide-react';
import { CustomLocation, Zone } from '../types';
import {
  detectBrowserGps,
  OsmPlaceSuggestion,
  reverseGeocodeNominatim,
  searchOsmLocations,
} from '../utils/geocodingUtils';
import { getPointLatLng } from '../utils/narailGeo';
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
  source: 'admin' | 'union' | 'osm';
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
  const [isOpen, setIsOpen] = useState(false);
  const [hasTyped, setHasTyped] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [osmResults, setOsmResults] = useState<OsmPlaceSuggestion[]>([]);
  const [osmSearching, setOsmSearching] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  // Debounced OpenStreetMap Nominatim search when user types >= 2 characters
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !hasTyped || trimmed.length < 2) {
      setOsmResults([]);
      setOsmSearching(false);
      return;
    }

    const controller = new AbortController();
    setOsmSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchOsmLocations(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setOsmResults(res);
        }
      } finally {
        if (!controller.signal.aborted) {
          setOsmSearching(false);
        }
      }
    }, 550);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, hasTyped]);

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

  // Instant ranked bilingual (Bengali + English phonetic) suggestions merging Local/Admin + OpenStreetMap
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

    if (!hasTyped || osmResults.length === 0) {
      return rankedLocal;
    }

    const existingNames = new Set(rankedLocal.map((x) => x.nameBn.trim().toLowerCase()));
    const osmMapped: LocationSuggestion[] = osmResults
      .filter((r) => !existingNames.has(r.nameBn.trim().toLowerCase()))
      .map((r) => ({
        key: r.id,
        nameBn: r.nameBn,
        nameEn: r.nameEn,
        subtitle: r.subtitle,
        lat: r.lat,
        lng: r.lng,
        source: 'osm',
        isCurrentZone: false,
      }));

    return [...rankedLocal, ...osmMapped].slice(0, 24);
  }, [localOptions, osmResults, query, hasTyped]);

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

  async function handleUseCurrentGps() {
    if (gpsLoading) return;
    setGpsError('');
    setGpsLoading(true);
    try {
      const coords = await detectBrowserGps();
      const addressLabel = await reverseGeocodeNominatim(coords.lat, coords.lng);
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
        commitSelection(suggestions[highlightIdx]);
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
                  {osmSearching && <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />}
                  {suggestions.length} টি ফলাফল
                </span>
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                {suggestions.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-slate-500 text-center">
                    {osmSearching
                      ? 'OpenStreetMap ও স্থানীয় লোকেশন খোঁজা হচ্ছে...'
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
                          commitSelection(opt);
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
                                : opt.source === 'osm'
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
                          {opt.source === 'osm' && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[9px] font-bold">
                              OpenStreetMap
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
