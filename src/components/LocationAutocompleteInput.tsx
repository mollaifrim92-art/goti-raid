import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, MapPin, PlusCircle, Search, X } from 'lucide-react';
import { Zone } from '../types';

export interface LocationSuggestion {
  key: string;
  nameBn: string;
  nameEn: string;
  zone?: Zone;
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
  onSelect: (option: { nameBn: string; nameEn: string; zone?: Zone }) => void;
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
  onSelect,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hasTyped, setHasTyped] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlightIdx, setHighlightIdx] = useState(0);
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

  // Flatten all landmarks across all active unions
  const allOptions = useMemo<LocationSuggestion[]>(() => {
    const list: LocationSuggestion[] = [];
    const seen = new Set<string>();

    // Current union points first
    if (currentZone) {
      for (const pt of currentZone.points) {
        const key = `${currentZone.id}:${pt.id}`;
        seen.add(key);
        list.push({
          key,
          nameBn: pt.nameBn,
          nameEn: pt.nameEn,
          zone: currentZone,
          isCurrentZone: true,
        });
      }
    }

    // Remaining active unions across Narail
    for (const z of zones) {
      if (currentZone && z.id === currentZone.id) continue;
      for (const pt of z.points) {
        const key = `${z.id}:${pt.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          key,
          nameBn: pt.nameBn,
          nameEn: pt.nameEn,
          zone: z,
          isCurrentZone: false,
        });
      }
    }

    return list;
  }, [zones, currentZone]);

  // Instant ranked suggestions as user types
  const suggestions = useMemo(() => {
    const trimmed = query.trim();
    const q = trimmed.toLowerCase();

    if (!q || !hasTyped) {
      return allOptions.slice(0, 20);
    }

    const scored: { item: LocationSuggestion; score: number }[] = [];

    for (const item of allOptions) {
      const bn = item.nameBn.toLowerCase();
      const en = item.nameEn.toLowerCase();
      const zBn = (item.zone?.nameBn || '').toLowerCase();
      const zEn = (item.zone?.nameEn || '').toLowerCase();
      const upz = (item.zone?.upazila || '').toLowerCase();

      let score = 0;
      if (bn === q || en === q) score += 100;
      else if (bn.startsWith(q) || en.startsWith(q)) score += 70;
      else if (bn.includes(q) || en.includes(q)) score += 45;
      else if (zBn.startsWith(q) || zEn.startsWith(q)) score += 30;
      else if (zBn.includes(q) || zEn.includes(q) || upz.includes(q)) score += 18;

      if (score > 0) {
        if (item.isCurrentZone) score += 25;
        scored.push({ item, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 24).map((s) => s.item);
  }, [allOptions, query, hasTyped]);

  const trimmedQuery = query.trim();
  const hasExactMatch = useMemo(
    () =>
      Boolean(trimmedQuery) &&
      allOptions.some(
        (o) =>
          o.nameBn.toLowerCase() === trimmedQuery.toLowerCase() ||
          o.nameEn.toLowerCase() === trimmedQuery.toLowerCase()
      ),
    [allOptions, trimmedQuery]
  );

  // Reset highlight index when list changes
  useEffect(() => {
    setHighlightIdx(0);
  }, [suggestions.length, trimmedQuery]);

  // Find union badge of currently selected value
  const selectedMeta = useMemo(() => {
    if (!value) return null;
    return allOptions.find((o) => o.nameBn === value) || null;
  }, [allOptions, value]);

  function commitSelection(option: { nameBn: string; nameEn: string; zone?: Zone }) {
    onSelect(option);
    setQuery(option.nameBn);
    setIsOpen(false);
    inputRef.current?.blur();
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
        const picked = suggestions[highlightIdx];
        commitSelection(picked);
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
    <div ref={containerRef} className="relative flex items-center gap-2">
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

        {/* Selected union helper tag when closed & cross-union */}
        {!isOpen && selectedMeta && !selectedMeta.isCurrentZone && selectedMeta.zone && (
          <div className="mt-0.5 pl-1 text-[10px] text-emerald-700 font-semibold truncate">
            {selectedMeta.zone.nameBn} · {selectedMeta.zone.upazila || 'নড়াইল'}
          </div>
        )}

        {/* Instant Autocomplete Suggestions Dropdown */}
        {isOpen && (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-[44px] z-40 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
          >
            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] font-bold text-slate-500">
              <span>{roleLabel} · জায়গার নাম লিখুন</span>
              <span className="font-mono-nums">{suggestions.length} টি ফলাফল</span>
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
              {suggestions.length === 0 ? (
                <div className="px-3 py-3 text-xs text-slate-500 text-center">
                  কোনো নির্দিষ্ট বাজার বা মোড় পাওয়া যায়নি। নিচে ক্লিক করে কাস্টম নাম যোগ করুন।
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
                            opt.isCurrentZone ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {opt.nameBn}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {opt.nameEn}
                            {opt.zone ? ` · ${opt.zone.nameBn}` : ''}
                            {opt.zone?.upazila ? ` (${opt.zone.upazila})` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {opt.isCurrentZone && (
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

              {/* Custom typed spot option */}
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
                  <span className="truncate">
                    &ldquo;{trimmedQuery}&rdquo; ব্যবহার করুন
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
