import { Suspense, lazy, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { Car, Smartphone, User } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';

const DriverPortal = lazy(() =>
  import('./components/DriverPortal').then((m) => ({ default: m.DriverPortal }))
);
import { OfflineIndicator } from './components/OfflineIndicator';
import { PassengerPortal } from './components/PassengerPortal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import gotiRideSplashImg from './assets/images/goti_ride_splash_1795889094872.jpg';
import { useGotiRideStore } from './services/dataService';
import { PortalRole } from './types';
import {
  GMP_QUOTA_EVENT,
  GOOGLE_MAPS_API_KEY,
  HAS_GOOGLE_MAPS_API_KEY,
} from './utils/googleMapsConfig';

function GotiRideApp() {
  const [portal, setPortal] = useState<PortalRole>('passenger');
  const [showSplash, setShowSplash] = useState(true);
  const [loggedInPassengerId, setLoggedInPassengerId] = useState<string | null>(null);
  const [loggedInDriverId, setLoggedInDriverId] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const store = useGotiRideStore();

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
    return () => window.removeEventListener(GMP_QUOTA_EVENT, onQuotaExceeded);
  }, []);

  const activeRidesCount = store.rides.filter((r) =>
    ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
  ).length;

  function handlePortalAuthenticated(role: 'passenger' | 'driver', id: string) {
    if (role === 'passenger') {
      setLoggedInPassengerId(id);
      setPortal('passenger');
    } else {
      setLoggedInDriverId(id);
      setPortal('driver');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Top Portal Switcher Bar (Passenger & Rider Only) */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Single-line Brand (click to replay splash screen) */}
        <button
          type="button"
          onClick={() => setShowSplash(true)}
          title="গতি রাইড স্প্ল্যাশ স্ক্রিন দেখুন"
          className="flex items-center gap-2 shrink-0 cursor-pointer group"
        >
          <img
            src="/icon.png"
            alt="গতি রাইড"
            className="w-9 h-9 rounded-xl object-contain shrink-0 shadow-xs group-hover:scale-105 transition-transform"
          />
          <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
            গতি রাইড
          </span>
        </button>

        {/* Zone 2: Portal Switcher Controls */}
        <nav
          aria-label="পোর্টাল সুইচার"
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0"
        >
          <button
            type="button"
            onClick={() => setPortal('passenger')}
            className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              portal === 'passenger'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>যাত্রী</span>
          </button>

          <button
            type="button"
            onClick={() => setPortal('driver')}
            className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              portal === 'driver'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>রাইডার</span>
          </button>
        </nav>

        {/* Zone 3: Install App & Live Sync Indicator */}
        <div className="flex items-center gap-3 shrink-0 text-xs font-medium text-slate-600 whitespace-nowrap">
          <PWAInstallButton />
          <div className="hidden md:flex items-center gap-3">
            <span>
              {store.connectionMode === 'firestore'
                ? 'লাইভ সংযোগ'
                : store.connectionMode === 'checking'
                  ? 'সংযুক্ত হচ্ছে...'
                  : 'লোকাল মোড'}
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-mono-nums text-emerald-700 font-semibold">
              {activeRidesCount}টি সক্রিয়
            </span>
          </div>
        </div>
      </header>

      {/* Main Responsive Stage (Passenger & Rider Only) */}
      <main className="flex-1 flex flex-col">
        <div className="relative flex-1 flex items-center justify-center md:p-6 lg:gap-10 overflow-hidden">
          {/* Subtle full-screen rural backdrop on desktop/tablet around the mobile frame */}
          <img
            src={gotiRideSplashImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="hidden md:block absolute inset-0 w-full h-full object-cover object-center opacity-30 blur-[3px] scale-105 pointer-events-none select-none"
          />
          <div className="hidden md:block absolute inset-0 bg-slate-100/65 pointer-events-none" />

          {/* Sleek Mobile App Frame on Desktop / Full-screen on Mobile */}
          <div className="relative z-10 w-full h-[calc(100dvh-56px)] md:h-[780px] md:max-h-[calc(100vh-100px)] md:max-w-[420px] md:rounded-[2.5rem] md:border-[8px] md:border-slate-900 md:shadow-2xl overflow-hidden bg-white flex flex-col">
            {/* Subtle Mobile Notch Bar on Desktop */}
            <div className="hidden md:flex items-center justify-between px-6 py-1.5 bg-slate-900 text-white text-[10px] font-mono-nums shrink-0">
              <span>গতি রাইড</span>
              <span className="w-16 h-3 rounded-full bg-slate-800 inline-block" />
              <span>4G · 100%</span>
            </div>

            <div className="flex-1 min-h-0">
              {showSplash ? (
                <SplashScreen onContinue={() => setShowSplash(false)} />
              ) : portal === 'passenger' ? (
                <PassengerPortal
                  users={store.users}
                  drivers={store.drivers}
                  faresZones={store.faresZones}
                  rides={store.rides}
                  customLocations={store.locations}
                  connectionMode={store.connectionMode}
                  loggedInId={loggedInPassengerId}
                  onAuthenticated={handlePortalAuthenticated}
                  onLogout={() => setLoggedInPassengerId(null)}
                  onCreateUser={store.createUser}
                  onUpdateUser={(id, patch) =>
                    store.updateUser(id, patch, { actorUserId: loggedInPassengerId })
                  }
                  onCreateDriver={store.createDriver}
                  onResetUserPassword={(id, password, recoveryProofAnswer) =>
                    store.updateUser(id, { password }, { recoveryProofAnswer })
                  }
                  onResetDriverPassword={(id, password, recoveryProofAnswer) =>
                    store.updateDriver(id, { password }, { recoveryProofAnswer })
                  }
                  onCreateRide={store.createRide}
                  onCancelRide={(id) =>
                    store.updateRideStatus(id, 'cancelled', { actorUserId: loggedInPassengerId })
                  }
                  onSubmitRideRating={(rideId, byRole, rating, note) =>
                    store.submitRideRating(rideId, byRole, rating, note, {
                      actorUserId: loggedInPassengerId,
                    })
                  }
                  onSendRideMessage={(input) =>
                    store.sendRideMessage(input, { actorUserId: loggedInPassengerId })
                  }
                />
              ) : (
                <Suspense
                  fallback={
                    <div className="p-8 text-center text-xs font-semibold text-slate-500">
                      রাইডার পোর্টাল লোড হচ্ছে...
                    </div>
                  }
                >
                  <DriverPortal
                    users={store.users}
                    drivers={store.drivers}
                    faresZones={store.faresZones}
                    rides={store.rides}
                    walletTopUps={store.walletTopUps}
                    commissionPayments={store.commissionPayments}
                    customLocations={store.locations}
                    connectionMode={store.connectionMode}
                    loggedInId={loggedInDriverId}
                    onAuthenticated={handlePortalAuthenticated}
                    onLogout={() => setLoggedInDriverId(null)}
                    onCreateUser={store.createUser}
                    onCreateDriver={store.createDriver}
                    onUpdateDriver={(id, patch) =>
                      store.updateDriver(id, patch, { actorDriverId: loggedInDriverId })
                    }
                    onResetUserPassword={(id, password, recoveryProofAnswer) =>
                      store.updateUser(id, { password }, { recoveryProofAnswer })
                    }
                    onResetDriverPassword={(id, password, recoveryProofAnswer) =>
                      store.updateDriver(id, { password }, { recoveryProofAnswer })
                    }
                    onToggleOnline={(id, isOnline) =>
                      store.updateDriver(id, { isOnline }, { actorDriverId: loggedInDriverId })
                    }
                    onAcceptRide={(rideId, driver) =>
                      store.acceptRide(rideId, driver, { actorDriverId: loggedInDriverId })
                    }
                    onUpdateRideStatus={(rideId, status) =>
                      store.updateRideStatus(rideId, status, { actorDriverId: loggedInDriverId })
                    }
                    onSubmitWalletTopUp={(input) =>
                      store.submitWalletTopUp(input, { actorDriverId: loggedInDriverId })
                    }
                    onSubmitRideRating={(rideId, byRole, rating, note) =>
                      store.submitRideRating(rideId, byRole, rating, note, {
                        actorDriverId: loggedInDriverId,
                      })
                    }
                    onSendRideMessage={(input) =>
                      store.sendRideMessage(input, { actorDriverId: loggedInDriverId })
                    }
                  />
                </Suspense>
              )}
            </div>
          </div>

          {/* Desktop Companion Guide (Passenger & Rider Only) */}
          <aside className="relative z-10 hidden xl:flex flex-col w-80 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
              <img
                src="/assets/aistudio/1_35591f52.png"
                alt="গতি রাইড গ্রামীণ রাইড শেয়ারিং"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-cover block"
              />
            </div>

            <div className="flex items-center gap-2.5 text-slate-900">
              <Smartphone className="w-5 h-5 text-emerald-600" />
              <h2 className="text-sm font-bold">
                দ্রুত ব্যবহার নির্দেশিকা · Quick Guide
              </h2>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              উপরের ট্যাব থেকে <strong>যাত্রী (Passenger)</strong> এবং{' '}
              <strong>রাইডার (Driver)</strong> পোর্টালের মধ্যে মুহূর্তেই সুইচ করে রাইড বুকিং ও ট্রিপ পরিচালনা করুন।
            </p>

            <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs">
              <div className="font-bold text-slate-800">উপলব্ধ সার্ভিস ও যানবাহন</div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                ভ্যান · ইজিবাইক · মটরবাইক · প্রাইভেট কার · এ্যাম্বুলেন্স — আপনার মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন বা সাইন আপ করুন।
              </p>
            </div>

            <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-500 leading-relaxed">
              সার্ভিস এলাকা: নড়াইল জেলার ৩টি উপজেলার মোট ৩৯টি ইউনিয়ন পরিষদ (নড়াইল সদর: ১৩টি, লোহাগড়া: ১২টি ও কালিয়া: ১৪টি ইউনিয়ন) ও সকল স্থানীয় বাজার/মোড়।
            </div>
          </aside>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      {HAS_GOOGLE_MAPS_API_KEY ? (
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          libraries={['marker', 'places', 'routes']}
          language="bn"
          region="BD"
        >
          <GotiRideApp />
        </APIProvider>
      ) : (
        <GotiRideApp />
      )}
    </ErrorBoundary>
  );
}
