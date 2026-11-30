import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';

interface SplashScreenProps {
  onContinue: () => void;
  autoAdvanceMs?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onContinue,
  autoAdvanceMs = 2800,
}) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!autoAdvanceMs || autoAdvanceMs <= 0) return;

    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, Math.max(400, autoAdvanceMs - 320));

    const doneTimer = window.setTimeout(() => {
      onContinue();
    }, autoAdvanceMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [autoAdvanceMs, onContinue]);

  function handleEnterNow() {
    setFading(true);
    window.setTimeout(onContinue, 180);
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-[#0b5e43] flex flex-col justify-between p-6 transition-opacity duration-300 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle radial glow behind the centered GOTI RIDE emblem */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(52,211,153,0.28),rgba(11,94,67,0.92)_62%,#063d2b_100%)]" />

      {/* Top Service Pill */}
      <div className="relative z-10 flex justify-center pt-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white text-[11px] font-semibold tracking-wide">
          <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
          <span>নড়াইল · যশোর · খুলনা · গোপালগঞ্জ</span>
        </div>
      </div>

      {/* Centered GOTI RIDE Logo Hero */}
      <div className="relative z-10 flex flex-col items-center text-center gap-4 my-auto">
        <div className="w-44 h-44 sm:w-48 sm:h-48 rounded-[2.2rem] p-1 bg-white/10 shadow-2xl shadow-black/40 ring-1 ring-white/20 flex items-center justify-center">
          <img
            src="/icon.png"
            alt="GOTI RIDE · গতি রাইড লোগো"
            className="w-full h-full object-contain rounded-[1.95rem] select-none"
          />
        </div>

        <div className="space-y-1.5 max-w-[260px]">
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            গতি রাইড · GOTI RIDE
          </h1>
          <p className="text-xs font-medium text-emerald-100/90 leading-relaxed">
            ভ্যান, ইজিবাইক, মটরবাইক, প্রাইভেট কার ও এ্যাম্বুলেন্স — হাতের মুঠোয় নিরাপদ যাত্রা
          </p>
        </div>
      </div>

      {/* Bottom Enter CTA */}
      <div className="relative z-10 flex flex-col items-center gap-2 pb-2">
        <button
          type="button"
          onClick={handleEnterNow}
          className="w-full max-w-[260px] h-12 rounded-2xl bg-white hover:bg-emerald-50 active:scale-[0.99] text-[#0b5e43] font-extrabold text-sm shadow-lg shadow-black/25 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <span>শুরু করুন</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
