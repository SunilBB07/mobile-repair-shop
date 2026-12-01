import { useCallback, useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { usePermissions } from '../lib/permissions';
import { BarChart3, ClipboardList, Coins, DatabaseBackup, Home, LogOut, Menu, Package, Receipt, ScrollText, Settings, ShoppingBag, Store, UserCog, Users, Wallet, Wrench, X } from 'lucide-react';

/* ------------------------------------------------------------------ *
 * Close the menu on Android back navigation using popstate.
 * ------------------------------------------------------------------ */
function useBackClose(active: boolean, onClose: () => void) {
  const handle = useCallback(() => onClose(), [onClose]);
  useEffect(() => {
    if (!active) return;
    // push a sentinel state so the back press closes the menu
    window.history.pushState({ mobileMenu: true }, '');
    window.addEventListener('popstate', handle);
    return () => {
      window.removeEventListener('popstate', handle);
      window.history.replaceState({}, document.title);
    };
  }, [active, handle]);
}

/* ------------------------------------------------------------------ *
 * Permission-gated menu item config
 * ------------------------------------------------------------------ */
interface MenuItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  perm?: string; // required permission — hidden if not present
}

const MORE_ITEMS: MenuItem[] = [
  { to: '/customers', label: 'Customers', icon: <Users size={22} />, perm: 'billing_create' },
  { to: '/items', label: 'Stock / Items', icon: <Package size={22} />, perm: 'inventory_edit' },
  { to: '/purchases', label: 'Purchases', icon: <ClipboardList size={22} />, perm: 'purchases_manage' },
  { to: '/suppliers', label: 'Suppliers', icon: <Store size={22} />, perm: 'purchases_manage' },
  { to: '/dues', label: 'Dues', icon: <Wallet size={22} />, perm: 'payment_collect' },
  { to: '/day-close', label: 'Day close', icon: <BarChart3 size={22} />, perm: 'reports_view' },
  { to: '/expenses', label: 'Expenses', icon: <Coins size={22} />, perm: 'expenses_manage' },
  { to: '/reports', label: 'Reports', icon: <BarChart3 size={22} />, perm: 'reports_view' },
  { to: '/staff', label: 'Staff', icon: <UserCog size={22} />, perm: 'delete_anything' },
  { to: '/audit', label: 'Audit', icon: <ScrollText size={22} />, perm: 'delete_anything' },
  { to: '/backup', label: 'Backup', icon: <DatabaseBackup size={22} />, perm: 'delete_anything' },
  { to: '/settings', label: 'Settings', icon: <Settings size={22} />, perm: 'delete_anything' },
];

const PLUS_ITEMS: MenuItem[] = [
  { to: '/jobs/new', label: 'New Job', icon: <Wrench size={22} />, perm: 'jobs_create' },
  { to: '/pos', label: 'Counter Sale', icon: <ShoppingBag size={22} />, perm: 'billing_create' },
  { to: '/purchases/new', label: 'Purchase', icon: <ClipboardList size={22} />, perm: 'purchases_manage' },
  { to: '/expenses', label: 'Expense', icon: <Coins size={22} />, perm: 'expenses_manage' },
];

function visible(items: MenuItem[], can: (p: string) => boolean) {
  return items.filter((it) => !it.perm || can(it.perm));
}

/* ------------------------------------------------------------------ *
 * Full-screen menu grid (More + Plus)
 * ------------------------------------------------------------------ */
function FullScreenMenu({
  title,
  items,
  onClose,
  onNavigate,
  footer,
}: {
  title: string;
  items: MenuItem[];
  onClose: () => void;
  onNavigate: (to: string) => void;
  footer?: React.ReactNode;
}) {
  useBackClose(true, onClose);
  return (
    <div className="fixed inset-0 z-50 bg-slate-50 animate-fade-in flex flex-col no-print">
      <div className="sticky top-0 flex items-center justify-between px-4 py-4 bg-white border-b border-slate-200">
        <h2 className="text-lg font-extrabold">{title}</h2>
        <button
          onClick={onClose}
          className="w-10 h-10 -mr-2 flex items-center justify-center text-slate-500 text-2xl"
          aria-label="Close menu"
        >
          <X size={20} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2 sm:grid-cols-3 content-start">
        {items.map((it) => (
          <button
            key={it.to}
            onClick={() => {
              onNavigate(it.to);
              onClose();
            }}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-white border border-slate-200 py-5 min-h-[88px] active:bg-slate-100"
          >
            <span className="text-3xl">{it.icon}</span>
            <span className="text-xs font-semibold text-slate-700 text-center px-1 leading-tight">
              {it.label}
            </span>
          </button>
        ))}
        {items.length === 0 && (
          <div className="col-span-2 text-sm text-slate-400 py-10 text-center">
            You do not have permission for this action
          </div>
        )}
      </div>
      {footer}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Bottom nav — 5 tabs + center + button
 * ------------------------------------------------------------------ */
export function MobileNav() {
  const { user, signOut } = useAuth();
  const { can, loaded } = usePermissions();
  const navigate = useNavigate();
  const [plusOpen, setPlusOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // show the + button if any new-action permission is present
  const plusActions = visible(PLUS_ITEMS, can);
  const showPlus = loaded && plusActions.length > 0;

  const billsPerm = can('billing_create');

  const tabClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 flex-1 min-h-[52px] px-1 ${
      active ? 'text-brand-700' : 'text-slate-500'
    }`;

  const doLogout = async () => {
    setMoreOpen(false);
    await signOut();
    navigate('/login');
  };

  return (
    <>
      {plusOpen && (
        <FullScreenMenu
          title="Start a new task"
          items={plusActions}
          onClose={() => setPlusOpen(false)}
          onNavigate={(to) => navigate(to)}
        />
      )}
      {moreOpen && (
        <FullScreenMenu
          title="More"
          items={visible(MORE_ITEMS, can)}
          onClose={() => setMoreOpen(false)}
          onNavigate={(to) => navigate(to)}
          footer={
            <button
              onClick={doLogout}
              className="mx-3 mb-3 bg-white border border-slate-200 rounded-2xl py-4 font-bold text-slate-700 shadow-sm no-print flex items-center justify-center gap-2"
              style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}
            >
              <LogOut size={16} /> Logout ({user?.email?.split('@')[0] || 'user'})
            </button>
          }
        />
      )}

      <nav
        className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 no-print"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-stretch">
          <NavLink to="/dashboard" className={({ isActive }) => tabClass(isActive)}>
            <Home size={20} />
            <span className="text-[11px] font-semibold">Home</span>
          </NavLink>
          <NavLink to="/jobs" className={({ isActive }) => tabClass(isActive)}>
            <Wrench size={20} />
            <span className="text-[11px] font-semibold">Jobs</span>
          </NavLink>

          {/* Center + button — when an action permission exists */}
          <div className="flex-1 flex items-center justify-center relative">
            {showPlus ? (
              <button
                onClick={() => setPlusOpen(true)}
                className="w-14 h-14 -mt-6 rounded-full bg-brand-600 text-white text-2xl font-bold shadow-lg flex items-center justify-center border-4 border-white active:scale-95 transition"
                aria-label="Naya kaam"
              >
                +
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-slate-300">·</span>
            )}
          </div>

          {billsPerm && (
            <NavLink to="/bills" className={({ isActive }) => tabClass(isActive)}>
              <Receipt size={20} />
              <span className="text-[11px] font-semibold">Bills</span>
            </NavLink>
          )}
          <button
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-h-[52px] px-1 ${
              moreOpen ? 'text-brand-700' : 'text-slate-500'
            }`}
            aria-label="More menu"
          >
            <Menu size={20} />
            <span className="text-[11px] font-semibold">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
