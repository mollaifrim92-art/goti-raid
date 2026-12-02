import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useGotiRideStore } from './services/dataService';

function OfficeAdminShell() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const store = useGotiRideStore({ enableStaffSync: true });

  const activeRidesCount = store.rides.filter((r) =>
    ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-40 min-h-14 py-2 bg-slate-900 text-white border-b border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/icon.png"
            alt="GOTI RIDE"
            className="w-8 h-8 rounded-xl object-contain shrink-0 bg-white p-0.5"
          />
          <div className="leading-tight min-w-0">
            <div className="text-xs sm:text-sm font-extrabold tracking-tight text-white flex items-center gap-1.5 flex-wrap">
              <span className="truncate">গতি রাইড · অফিস কন্ট্রোল</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30 shrink-0">
                <ShieldCheck className="w-3 h-3" />
                Boss &amp; Staff
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-medium text-slate-300 shrink-0 whitespace-nowrap">
          <span className="hidden sm:inline">
            {store.connectionMode === 'firestore'
              ? 'লাইভ ডাটাবেস সিঙ্ক'
              : store.connectionMode === 'checking'
                ? 'সংযুক্ত হচ্ছে...'
                : 'লোকাল মোড'}
          </span>
          <span className="hidden sm:inline text-slate-600">·</span>
          <span className="font-mono-nums text-emerald-400 font-semibold">
            {activeRidesCount}টি সক্রিয়
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto p-3 sm:p-6">
        <AdminPortal
          users={store.users}
          drivers={store.drivers}
          faresZones={store.faresZones}
          rides={store.rides}
          walletTopUps={store.walletTopUps}
          locations={store.locations}
          commissionPayments={store.commissionPayments}
          staffAccounts={store.staffAccounts}
          currentOfficeProfile={store.currentOfficeProfile}
          connectionMode={store.connectionMode}
          connectionNote={store.connectionNote}
          adminToken={adminToken}
          onAdminAuthenticated={setAdminToken}
          onSyncSeedToFirestore={store.syncSeedToFirestore}
          onCreateUser={store.createUser}
          onUpdateUser={(id, patch) => store.updateUser(id, patch, { adminToken })}
          onDeleteUser={(id) => store.deleteUser(id, adminToken)}
          onCreateDriver={(input) => store.createDriver(input, { adminToken })}
          onUpdateDriver={(id, patch) => store.updateDriver(id, patch, { adminToken })}
          onDeleteDriver={(id) => store.deleteDriver(id, adminToken)}
          onSaveFaresZones={(zones, fares, settingsPatch) =>
            store.saveFaresZones(zones, fares, settingsPatch, adminToken)
          }
          onReviewWalletTopUp={(topupId, decision, adminNote) =>
            store.reviewWalletTopUp(topupId, decision, adminNote, adminToken)
          }
          onCreateLocation={(input) => store.createLocation(input, adminToken)}
          onUpdateLocation={(id, patch) => store.updateLocation(id, patch, adminToken)}
          onDeleteLocation={(id) => store.deleteLocation(id, adminToken)}
          onRecordCommissionPayment={(input) => store.recordCommissionPayment(input, adminToken)}
          onAdminAssignDriverToRide={(rideId, driverId) =>
            store.adminAssignDriverToRide(rideId, driverId, adminToken)
          }
          onAdminUpdateRideStatus={(rideId, status) =>
            store.adminUpdateRideStatus(rideId, status, adminToken)
          }
          onAdminDeleteRide={(rideId) => store.adminDeleteRide(rideId, adminToken)}
          onCreateStaffAccount={(input) => store.createStaffAccount(input, adminToken)}
          onUpdateStaffAccount={(emailId, patch) =>
            store.updateStaffAccount(emailId, patch, adminToken)
          }
          onDeleteStaffAccount={(emailId) => store.deleteStaffAccount(emailId, adminToken)}
          onResetDemoData={() => store.resetDemoData(adminToken)}
        />
      </main>
      <OfflineIndicator />
    </div>
  );
}

export default function AdminApp() {
  return (
    <ErrorBoundary>
      <OfficeAdminShell />
    </ErrorBoundary>
  );
}
