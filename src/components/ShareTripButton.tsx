import React, { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { Ride } from '../types';

interface ShareTripButtonProps {
  ride: Ride;
}

const STATUS_LABELS: Record<Ride['status'], string> = {
  searching: 'ড্রাইভার খোঁজা হচ্ছে (Searching)',
  accepted: 'রাইডার গ্রহণ করেছেন (Accepted)',
  arrived: 'রাইডার পিকআপে পৌঁছেছেন (Arrived)',
  on_trip: 'যাত্রা চলছে (On Trip)',
  completed: 'সম্পন্ন হয়েছে (Completed)',
  cancelled: 'বাতিল হয়েছে (Cancelled)',
};

export const ShareTripButton: React.FC<ShareTripButtonProps> = ({ ride }) => {
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const safeDist = Number.isFinite(ride.distanceKm) ? ride.distanceKm : 0;
    const safeFare = Number.isFinite(ride.fare) ? ride.fare : 0;
    const lines = [
      `গতি রাইড · Goti Ride লাইভ ট্রিপ তথ্য`,
      `স্ট্যাটাস: ${STATUS_LABELS[ride.status]}`,
      `রুট: ${ride.pickup} → ${ride.dropoff} (${ride.zone}, ${safeDist.toFixed(1)} km)`,
      `গাড়ি: ${ride.vehicleType}${ride.driverVehicleNumber ? ` (${ride.driverVehicleNumber})` : ''}`,
      ride.driverName
        ? `রাইডার: ${ride.driverName} (${ride.driverPhone || ''})`
        : 'রাইডার: খোঁজা হচ্ছে...',
      `যাত্রী: ${ride.passengerName}`,
      `ভাড়া: ৳${safeFare} (${ride.paymentMethod})`,
      shareUrl ? `লিঙ্ক: ${shareUrl}` : '',
    ].filter(Boolean);

    const text = lines.join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'গতি রাইড · লাইভ ট্রিপ',
          text,
        });
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
        return;
      } catch (err) {
        // Fall through to clipboard if share was cancelled or unsupported in iframe
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      className={`h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
        copied
          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
      }`}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-600" />
          <span>ট্রিপের তথ্য কপি হয়েছে · Copied</span>
        </>
      ) : (
        <>
          <Share2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>ট্রিপ শেয়ার করুন · Share Trip</span>
        </>
      )}
    </button>
  );
};
