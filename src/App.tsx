import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { Meh, Settings } from 'lucide-react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Spinner } from './components/ui';
import { OfflineBanner, useOfflineStatus, useVersionRefresh } from './components/PwaBanners';
import { MobileNav } from './components/MobileNav';
import { FeedbackProvider } from './components/feedback';
import { AppHeader } from './components/ui';
import { SETUP_INCOMPLETE } from './lib/supabase';
import { LoginPage } from './pages/Login';
import { AuthCallbackPage } from './pages/AuthCallback';
import { PasswordResetPage } from './pages/PasswordReset';
import { SettingsPage } from './pages/Settings';

/** React error boundary — shows a message instead of a blank screen when a page crashes */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // keep the detail in the console — can be checked after deployment
    console.error('Page crash:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-50">
          <div className="text-5xl mb-4"><Meh size={48} /></div>
          <h1 className="text-xl font-extrabold text-slate-800">Something went wrong</h1>
          <p className="text-sm text-slate-500 mt-2 max-w-md">
            The page failed to load — reload.
          </p>
          <p className="text-xs text-slate-400 mt-3 max-w-lg break-all">
            {this.state.error.message}
          </p>
          <button
            className="btn-primary mt-4"
            onClick={() => window.location.reload()}
          >
            Reload page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Public tracking page — lazy-loaded separately from sign-in screens.
const TrackPage = lazy(() => import('./pages/Track').then((m) => ({ default: m.TrackPage })));
import { JobsPage } from './pages/Jobs';
import { JobNewPage } from './pages/JobNew';
import { JobDetailPage } from './pages/JobDetail';
import { PrintPage } from './pages/Print';
import { ItemsPage } from './pages/Items';
import { ItemDetailPage } from './pages/ItemDetail';
import { SuppliersPage } from './pages/Suppliers';
import { SupplierDetailPage } from './pages/SupplierDetail';
import { DashboardPage } from './pages/Dashboard';
import { PurchasesPage } from './pages/Purchases';
import { PurchaseNewPage } from './pages/PurchaseNew';
import { PurchaseDetailPage } from './pages/PurchaseDetail';
import { InventoryPage } from './pages/Inventory';
import { BillNewPage } from './pages/BillNew';
import { InvoicesPage } from './pages/Invoices';
import { InvoiceDetailPage } from './pages/InvoiceDetail';
import { PosPage } from './pages/Pos';
import { DuesPage } from './pages/Dues';
import { DayClosePage } from './pages/DayClose';
import { CustomersPage } from './pages/Customers';
import { CustomerDetailPage } from './pages/CustomerDetail';
import { ExpensesPage } from './pages/Expenses';
import { ReportsPage } from './pages/Reports';
import { StaffPage } from './pages/Staff';
import { AuditLogPage } from './pages/AuditLog';
import { BackupPage } from './pages/Backup';

/** Env vars missing — login does not show, the setup message is displayed */
function SetupGate() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-50">
      <div className="text-5xl mb-4"><Settings size={48} /></div>
      <h1 className="text-xl font-extrabold text-slate-800">Setup incomplete</h1>
      <p className="text-sm text-slate-500 mt-2 max-w-md">
        Supabase env variables are missing — add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY,
        then reload.
      </p>
    </div>
  );
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner label="Loading app…" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Shell>{children}</Shell>;
}

/** Route-to-title map for the sticky header. */
function routeTitle(pathname: string): string {
  const m = [
    [/^\/dashboard$/, 'Dashboard'],
    [/^\/jobs\/new$/, 'Naya Job'],
    [/^\/jobs\/[^/]+$/, 'Job Detail'],
    [/^\/jobs$/, 'Jobs'],
    [/^\/print\/[^/]+$/, 'Print'],
    [/^\/settings$/, 'Settings'],
    [/^\/inventory$/, 'Inventory'],
    [/^\/items\/[^/]+$/, 'Item Detail'],
    [/^\/items$/, 'Stock / Items'],
    [/^\/suppliers\/[^/]+$/, 'Supplier'],
    [/^\/suppliers$/, 'Suppliers'],
    [/^\/purchases\/new$/, 'Naya Purchase'],
    [/^\/purchases\/[^/]+$/, 'Purchase'],
    [/^\/purchases$/, 'Purchases'],
    [/^\/bills\/new\/[^/]+$/, 'Bill Banaye'],
    [/^\/bills\/[^/]+$/, 'Bill Detail'],
    [/^\/bills$/, 'Bills'],
    [/^\/pos$/, 'POS'],
    [/^\/dues$/, 'Dues'],
    [/^\/day-close$/, 'Day Close'],
    [/^\/customers\/[^/]+$/, 'Customer'],
    [/^\/customers$/, 'Customers'],
    [/^\/expenses$/, 'Expenses'],
    [/^\/reports$/, 'Reports'],
    [/^\/staff$/, 'Staff'],
    [/^\/audit$/, 'Audit Log'],
    [/^\/backup$/, 'Backup'],
  ] as const;
  for (const [re, title] of m) {
    if (re.test(pathname)) return title;
  }
  return 'Mobile Repair Shop';
}

/** Shared sticky header with a back button and page title. */
function TopHeader() {
  const location = useLocation();
  const navigate = useNavigate();
  const title = routeTitle(location.pathname);
  const isHome = location.pathname === '/dashboard';
  return (
    <AppHeader
      title={title}
      onBack={isHome ? undefined : () => navigate(-1)}
    />
  );
}

/** Page shell — sticky header + content + mobile nav + PWA banners */
function Shell({ children }: { children: React.ReactNode }) {
  const { offline } = useOfflineStatus();
  const versionBanner = useVersionRefresh();
  return (
    <div className="min-h-screen pb-20 overflow-x-clip">
      <OfflineBanner offline={offline} />
      <TopHeader />
      {children}
      <MobileNav />
      {versionBanner}
    </div>
  );
}

/** The tracking page /track is lazy-loaded in Phase 2 (public) */

export default function App() {
  if (SETUP_INCOMPLETE) return <SetupGate />;
  return (
    <ErrorBoundary>
    <FeedbackProvider>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/auth/reset" element={<PasswordResetPage />} />
      <Route
        path="/track"
        element={
          <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Spinner label="Loading…" /></div>}>
            <TrackPage />
          </Suspense>
        }
      />
      <Route path="/jobs" element={<Protected><JobsPage /></Protected>} />
      <Route path="/jobs/new" element={<Protected><JobNewPage /></Protected>} />
      <Route path="/jobs/:id" element={<Protected><JobDetailPage /></Protected>} />
      <Route path="/print/:id" element={<Protected><PrintPage /></Protected>} />
      <Route path="/settings" element={<Protected><SettingsPage /></Protected>} />
      <Route path="/inventory" element={<Protected><InventoryPage /></Protected>} />
      <Route path="/items" element={<Protected><ItemsPage /></Protected>} />
      <Route path="/items/:id" element={<Protected><ItemDetailPage /></Protected>} />
      <Route path="/suppliers" element={<Protected><SuppliersPage /></Protected>} />
      <Route path="/suppliers/:id" element={<Protected><SupplierDetailPage /></Protected>} />
      <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
      <Route path="/purchases" element={<Protected><PurchasesPage /></Protected>} />
      <Route path="/purchases/new" element={<Protected><PurchaseNewPage /></Protected>} />
      <Route path="/purchases/:id" element={<Protected><PurchaseDetailPage /></Protected>} />
      <Route path="/bills" element={<Protected><InvoicesPage /></Protected>} />
      <Route path="/bills/new/:jobId" element={<Protected><BillNewPage /></Protected>} />
      <Route path="/bills/:id" element={<Protected><InvoiceDetailPage /></Protected>} />
      <Route path="/pos" element={<Protected><PosPage /></Protected>} />
      <Route path="/dues" element={<Protected><DuesPage /></Protected>} />
      <Route path="/day-close" element={<Protected><DayClosePage /></Protected>} />
      <Route path="/customers" element={<Protected><CustomersPage /></Protected>} />
      <Route path="/customers/:id" element={<Protected><CustomerDetailPage /></Protected>} />
      <Route path="/expenses" element={<Protected><ExpensesPage /></Protected>} />
      <Route path="/reports" element={<Protected><ReportsPage /></Protected>} />
      <Route path="/staff" element={<Protected><StaffPage /></Protected>} />
      <Route path="/audit" element={<Protected><AuditLogPage /></Protected>} />
      <Route path="/backup" element={<Protected><BackupPage /></Protected>} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
    </FeedbackProvider>
    </ErrorBoundary>
  );
}
