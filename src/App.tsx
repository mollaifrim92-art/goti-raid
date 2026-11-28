import { useState } from 'react';
import { Car, Navigation, ShieldCheck, Smartphone, User } from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { DriverPortal } from './components/DriverPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PassengerPortal } from './components/PassengerPortal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import gotiRideSplashImg from './assets/images/goti_ride_splash_1795889094872.jpg';
import { useGotiRideStore } from './services/dataService';
import { PortalRole } from './types';

function GotiRideApp() {
  const [portal, setPortal] = useState<PortalRole>('passenger');
  const [showSplash, setShowSplash] = useState(true);
  const [loggedInPassengerId, setLoggedInPassengerId] = useState<string | null>(null);
  const [loggedInDriverId, setLoggedInDriverId] = useState<string | null>(null);
  const store = useGotiRideStore();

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
      {/* Top 3-Zone Portal Switcher Bar */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Single-line Brand (click to replay splash screen) */}
        <button
          type="button"
          onClick={() => {
            if (portal === 'admin') setPortal('passenger');
            setShowSplash(true);
          }}
          title="গতি রাইড স্প্ল্যাশ স্ক্রিন দেখুন"
          className="flex items-center gap-2 shrink-0 cursor-pointer group"
        >
          <div className="w-8 h-8 rounded-xl bg-emerald-600 group-hover:bg-emerald-700 text-white flex items-center justify-center transition-colors">
            <Navigation className="w-4 h-4" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
            গতি রাইড · Goti Ride
          </span>
        </button>

        {/* Zone 2: Portal Switcher Controls */}
        <nav
          aria-label="Portal Switcher"
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0"
        >
          <button
            type="button"
            onClick={() => setPortal('passenger')}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              portal === 'passenger'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>যাত্রী</span>
            <span className="hidden sm:inline">· Passenger</span>
          </button>

          <button
            type="button"
            onClick={() => setPortal('driver')}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              portal === 'driver'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>রাইডার</span>
            <span className="hidden sm:inline">· Driver</span>
          </button>

          <button
            type="button"
            onClick={() => setPortal('admin')}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              portal === 'admin'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>অ্যাডমিন</span>
            <span className="hidden sm:inline">· Admin</span>
          </button>
        </nav>

        {/* Zone 3: Install App & Live Sync Indicator */}
        <div className="flex items-center gap-3 shrink-0 text-xs font-medium text-slate-600 whitespace-nowrap">
          <PWAInstallButton />
          <div className="hidden md:flex items-center gap-3">
            <span>
              {store.connectionMode === 'firestore'
                ? 'Firestore Live'
                : store.connectionMode === 'checking'
                  ? 'Connecting...'
                  : 'Local Mode'}
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-mono-nums text-emerald-700 font-semibold">
              {activeRidesCount} Active
            </span>
          </div>
        </div>
      </header>

      {/* Main Responsive Stage */}
      <main className="flex-1 flex flex-col">
        {portal === 'admin' ? (
          <div className="flex-1 w-full max-w-6xl mx-auto p-3 sm:p-6">
            <AdminPortal
              users={store.users}
              drivers={store.drivers}
              faresZones={store.faresZones}
              rides={store.rides}
              walletTopUps={store.walletTopUps}
              connectionMode={store.connectionMode}
              connectionNote={store.connectionNote}
              onCreateUser={store.createUser}
              onUpdateUser={store.updateUser}
              onDeleteUser={store.deleteUser}
              onCreateDriver={store.createDriver}
              onUpdateDriver={store.updateDriver}
              onDeleteDriver={store.deleteDriver}
              onSaveFaresZones={store.saveFaresZones}
              onReviewWalletTopUp={store.reviewWalletTopUp}
              onResetDemoData={store.resetDemoData}
            />
          </div>
        ) : (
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
                    connectionMode={store.connectionMode}
                    loggedInId={loggedInPassengerId}
                    onAuthenticated={handlePortalAuthenticated}
                    onLogout={() => setLoggedInPassengerId(null)}
                    onCreateUser={store.createUser}
                    onUpdateUser={store.updateUser}
                    onCreateDriver={store.createDriver}
                    onResetUserPassword={(id, password) => store.updateUser(id, { password })}
                    onResetDriverPassword={(id, password) => store.updateDriver(id, { password })}
                    onCreateRide={store.createRide}
                    onCancelRide={(id) => store.updateRideStatus(id, 'cancelled')}
                    onSubmitRideRating={store.submitRideRating}
                    onSendRideMessage={store.sendRideMessage}
                  />
                ) : (
                  <DriverPortal
                    users={store.users}
                    drivers={store.drivers}
                    faresZones={store.faresZones}
                    rides={store.rides}
                    walletTopUps={store.walletTopUps}
                    connectionMode={store.connectionMode}
                    loggedInId={loggedInDriverId}
                    onAuthenticated={handlePortalAuthenticated}
                    onLogout={() => setLoggedInDriverId(null)}
                    onCreateUser={store.createUser}
                    onCreateDriver={store.createDriver}
                    onUpdateDriver={store.updateDriver}
                    onResetUserPassword={(id, password) => store.updateUser(id, { password })}
                    onResetDriverPassword={(id, password) => store.updateDriver(id, { password })}
                    onToggleOnline={(id, isOnline) => store.updateDriver(id, { isOnline })}
                    onAcceptRide={store.acceptRide}
                    onUpdateRideStatus={store.updateRideStatus}
                    onSubmitWalletTopUp={store.submitWalletTopUp}
                    onSubmitRideRating={store.submitRideRating}
                    onSendRideMessage={store.sendRideMessage}
                  />
                )}
              </div>
            </div>

            {/* Desktop Companion Guide (Prevents isolated void on wide screens) */}
            <aside className="relative z-10 hidden xl:flex flex-col w-80 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 text-slate-900">
                <Smartphone className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold">
                  তাৎক্ষণিক টেস্টিং গাইড · Quick Test
                </h2>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                উপরের ট্যাব থেকে <strong>যাত্রী (Passenger)</strong>,{' '}
                <strong>রাইডার (Driver)</strong> এবং <strong>অ্যাডমিন (Admin)</strong> পোর্টালের মধ্যে মুহূর্তেই সুইচ করে রিয়েল-টাইম রাইড সিঙ্ক পরীক্ষা করুন।
              </p>

              <div className="border-t border-slate-100 pt-3 space-y-2.5 text-xs">
                <div>
                  <div className="font-bold text-slate-800">১. অ্যাডমিন লগইন (Admin)</div>
                  <div className="font-mono-nums text-slate-500">ID: admin · Pass: 1234</div>
                </div>
                <div>
                  <div className="font-bold text-slate-800">২. ডেমো যাত্রী (Passenger)</div>
                  <div className="font-mono-nums text-slate-500">
                    Phone: 01711223344 · Pass: 1234
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-800">৩. ডেমো রাইডার (Drivers)</div>
                  <div className="text-slate-500 space-y-0.5 font-mono-nums text-[11px]">
                    <div>মটরবাইক: 01811223344 / 1234</div>
                    <div>ইজিবাইক: 01822334455 / 1234</div>
                    <div>ভ্যান: 01833445566 / 1234</div>
                    <div>প্রাইভেট কার: 01844556677 / 1234</div>
                    <div>এ্যাম্বুলেন্স: 01855667788 / 1234</div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-500 leading-relaxed">
                সার্ভিস এলাকা: নড়াইল জেলার ৩টি উপজেলার মোট ৩৯টি ইউনিয়ন পরিষদ (নড়াইল সদর: ১৩টি, লোহাগড়া: ১২টি ও কালিয়া: ১৪টি ইউনিয়ন) ও সকল স্থানীয় বাজার/মোড়।
              </div>
            </aside>
          </div>
        )}
      </main>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GotiRideApp />
    </ErrorBoundary>
  );
}
