import { Suspense, lazy, useState } from 'react';
import { Car, ShieldCheck, Smartphone, User } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';

const AdminPortal = lazy(() =>
  import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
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

function GotiRideApp() {
  const [portal, setPortal] = useState<PortalRole>('passenger');
  const [showSplash, setShowSplash] = useState(true);
  const [loggedInPassengerId, setLoggedInPassengerId] = useState<string | null>(null);
  const [loggedInDriverId, setLoggedInDriverId] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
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
          onClick={() => setShowSplash(true)}
          title="গতি রাইড স্প্ল্যাশ স্ক্রিন দেখুন"
          className="flex items-center gap-2 shrink-0 cursor-pointer group"
        >
          <img
            src="/icon.png"
            alt="GOTI RIDE"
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
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              portal === 'driver'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>রাইডার</span>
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

      {/* Main Responsive Stage */}
      <main className="flex-1 flex flex-col">
        {portal === 'admin' ? (
          <div className="w-full max-w-6xl mx-auto p-3 sm:p-6">
            <Suspense
              fallback={
                <div className="p-8 text-center text-xs font-semibold text-slate-500">
                  অ্যাডমিন প্যানেল লোড হচ্ছে...
                </div>
              }
            >
              <AdminPortal
                users={store.users}
                drivers={store.drivers}
                faresZones={store.faresZones}
                rides={store.rides}
                walletTopUps={store.walletTopUps}
                locations={store.locations}
                commissionPayments={store.commissionPayments}
                connectionMode={store.connectionMode}
                connectionNote={store.connectionNote}
                adminToken={adminToken}
                onAdminAuthenticated={setAdminToken}
                onSyncSeedToFirestore={store.syncSeedToFirestore}
                onCreateUser={store.createUser}
                onUpdateUser={(id, patch) =>
                  store.updateUser(id, patch, { adminToken })
                }
                onDeleteUser={(id) => store.deleteUser(id, adminToken)}
                onCreateDriver={(input) => store.createDriver(input, { adminToken })}
                onUpdateDriver={(id, patch) =>
                  store.updateDriver(id, patch, { adminToken })
                }
                onDeleteDriver={(id) => store.deleteDriver(id, adminToken)}
                onSaveFaresZones={(zones, fares, settingsPatch) =>
                  store.saveFaresZones(zones, fares, settingsPatch, adminToken)
                }
                onReviewWalletTopUp={(topupId, decision, adminNote) =>
                  store.reviewWalletTopUp(topupId, decision, adminNote, adminToken)
                }
                onCreateLocation={(input) => store.createLocation(input, adminToken)}
                onUpdateLocation={(id, patch) =>
                  store.updateLocation(id, patch, adminToken)
                }
                onDeleteLocation={(id) => store.deleteLocation(id, adminToken)}
                onRecordCommissionPayment={(input) =>
                  store.recordCommissionPayment(input, adminToken)
                }
                onResetDemoData={() => store.resetDemoData(adminToken)}
              />
            </Suspense>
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

            {/* Desktop Companion Guide (Prevents isolated void on wide screens) */}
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
                  তাৎক্ষণিক টেস্টিং গাইড · Quick Test
                </h2>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                উপরের ট্যাব থেকে <strong>যাত্রী (Passenger)</strong>,{' '}
                <strong>রাইডার (Driver)</strong> এবং{' '}
                <strong>অ্যাডমিন (Admin)</strong> পোর্টালের মধ্যে মুহূর্তেই সুইচ করে রিয়েল-টাইম রাইড সিঙ্ক ও বুকিং পরীক্ষা করুন।
              </p>

              <div className="border-t border-slate-100 pt-3 space-y-2.5 text-xs">
                <div>
                  <div className="font-bold text-slate-800">১. ডেমো যাত্রী (Passenger)</div>
                  <div className="font-mono-nums text-slate-500">
                    Phone: 01711223344 (দ্রুত লগইন বাটন)
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-800">২. ডেমো রাইডার (Drivers)</div>
                  <div className="text-slate-500 space-y-0.5 font-mono-nums text-[11px]">
                    <div>মটরবাইক: 01811223344</div>
                    <div>ইজিবাইক: 01822334455</div>
                    <div>ভ্যান: 01833445566</div>
                    <div>প্রাইভেট কার: 01844556677</div>
                    <div>এ্যাম্বুলেন্স: 01855667788</div>
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-800">৩. অ্যাডমিন লগইন (Admin)</div>
                  <div className="text-slate-500 text-[11px]">
                    সুরক্ষিত অ্যাডমিন পাসওয়ার্ড বা Google অ্যাডমিন (mollaifrim92@gmail.com) দিয়ে সরাসরি প্রবেশ করুন।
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
