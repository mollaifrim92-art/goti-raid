import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useAdminStore } from './services/dataService';

function GotiRideAdminApp() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const store = useAdminStore();

  const activeRidesCount = store.rides.filter((r) =>
    ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src="/icon.png"
            alt="GOTI RIDE Admin"
            className="w-9 h-9 rounded-xl object-contain shrink-0 shadow-xs"
          />
          <div className="flex items-center gap-2">
            <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              গতি রাইড · Admin Console
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Standalone Admin
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs font-medium text-slate-600 whitespace-nowrap">
          <span>
            {store.connectionMode === 'firestore'
              ? 'লাইভ সংযোগ'
              : store.connectionMode === 'checking'
                ? 'সংযুক্ত হচ্ছে...'
                : 'লোকাল মোড'}
          </span>
          <span className="text-slate-300">·</span>
          <span className="font-mono-nums text-emerald-700 font-semibold">
            {activeRidesCount}টি সক্রিয় ট্রিপ
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto p-3 sm:p-6">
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
          onUpdateUser={(id, patch) => store.updateUser(id, patch, adminToken)}
          onDeleteUser={(id) => store.deleteUser(id, adminToken)}
          onCreateDriver={(input) => store.createDriver(input, adminToken)}
          onUpdateDriver={(id, patch) => store.updateDriver(id, patch, adminToken)}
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
          onRecordCommissionPayment={(input) =>
            store.recordCommissionPayment(input, adminToken)
          }
          onResetDemoData={() => store.resetDemoData(adminToken)}
        />
      </main>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GotiRideAdminApp />
    </ErrorBoundary>
  );
}
