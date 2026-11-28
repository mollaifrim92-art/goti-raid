import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import gotiRideSplashImg from '../assets/images/goti_ride_splash_1795889094872.jpg';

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
      className={`relative w-full h-full overflow-hidden bg-amber-50 transition-opacity duration-300 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Full-bleed responsive splash illustration (centered logo + winding rural road) */}
      <img
        src={gotiRideSplashImg}
        alt="গতি রাইড · Goti Ride rural Bangladesh splash screen illustration"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center select-none"
      />

      {/* Subtle bottom gradient bar only (leaves centered emblem and vehicles unobstructed) */}
      <div className="absolute inset-x-0 bottom-0 p-5 pt-12 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent flex flex-col items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold tracking-wide">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>যশোর · খুলনা · নড়াইল গ্রামীণ রাইড শেয়ার</span>
        </div>

        <button
          type="button"
          onClick={handleEnterNow}
          className="w-full max-w-[260px] h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-bold text-sm shadow-lg shadow-emerald-950/30 inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <span>শুরু করুন · Continue</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
