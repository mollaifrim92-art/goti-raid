import React, { useState } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { Ride } from '../types';

interface RideRatingCardProps {
  ride: Ride;
  role: 'passenger' | 'driver';
  onSubmitRating: (
    rideId: string,
    byRole: 'passenger' | 'driver',
    rating: number,
    note?: string
  ) => Promise<void>;
}

const RATING_LABELS: Record<number, string> = {
  1: '১ · খুব খারাপ (Poor)',
  2: '২ · মোটামুটি (Fair)',
  3: '৩ · ভালো (Good)',
  4: '৪ · খুব ভালো (Very Good)',
  5: '৫ · অসাধারণ (Excellent)',
};

export const RideRatingCard: React.FC<RideRatingCardProps> = ({
  ride,
  role,
  onSubmitRating,
}) => {
  const existingRating =
    role === 'passenger' ? ride.ratingByPassenger : ride.ratingByDriver;
  const existingNote =
    role === 'passenger' ? ride.ratingNoteByPassenger : ride.ratingNoteByDriver;

  const [selectedStars, setSelectedStars] = useState<number>(5);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (ride.status !== 'completed') return null;

  if (existingRating) {
    return (
      <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="w-4 h-4" />
            আপনার রেটিং জমা হয়েছে · Rating Submitted
          </span>
          <div className="inline-flex items-center gap-0.5 text-amber-500">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-3.5 h-3.5 ${
                  star <= existingRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                }`}
              />
            ))}
          </div>
        </div>
        {existingNote && (
          <p className="text-[11px] text-emerald-900/80 italic">&ldquo;{existingNote}&rdquo;</p>
        )}
      </div>
    );
  }

  const targetTitle =
    role === 'passenger'
      ? `রাইডার ${ride.driverName || ''} কে রেটিং দিন`
      : `যাত্রী ${ride.passengerName} কে রেটিং দিন`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await onSubmitRating(ride.id, role, selectedStars, note);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'রেটিং জমা দেওয়া যায়নি।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 rounded-2xl border border-amber-200 bg-amber-50/60 space-y-3"
    >
      <div>
        <div className="text-xs font-bold text-slate-900">
          {targetTitle} · Rate this Trip (1–5)
        </div>
        <div className="text-[11px] text-slate-600">
          {ride.pickup} → {ride.dropoff} (৳{ride.fare})
        </div>
      </div>

      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= selectedStars;
            return (
              <button
                key={star}
                type="button"
                onClick={() => setSelectedStars(star)}
                className="p-1 rounded-lg hover:bg-amber-100 transition-colors cursor-pointer"
                aria-label={`${star} star`}
              >
                <Star
                  className={`w-7 h-7 transition-transform ${
                    active
                      ? 'fill-amber-400 text-amber-500 scale-105'
                      : 'text-slate-300'
                  }`}
                />
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-bold text-amber-800">
          {RATING_LABELS[selectedStars]}
        </span>
      </div>

      <input
        type="text"
        maxLength={200}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="মন্তব্য লিখুন (ঐচ্ছিক) · Short feedback..."
        className="w-full h-9 px-3 rounded-xl border border-amber-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
      />

      {errorMsg && (
        <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 text-white text-xs font-bold transition-colors cursor-pointer"
      >
        {submitting ? 'জমা হচ্ছে...' : `${selectedStars} স্টার রেটিং পাঠান · Submit Rating`}
      </button>
    </form>
  );
};
