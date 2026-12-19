import {
  Activity,
  Bus,
  LayoutDashboard,
  LogOut,
  MapPin,
  Shield,
  X,
} from 'lucide-react';
import { API_BASE_URL } from '../config';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'fleet', label: 'Fleet Registry', icon: Bus },
  { id: 'trips', label: 'Live Operations', icon: Activity },
  { id: 'routes', label: 'Routes Coverage', icon: MapPin },
];

export default function AdminSidebar({
  activeSection,
  onSelectSection,
  stats,
  mobileOpen,
  onCloseMobile,
  onSignOut,
}) {
  const getBadge = (id) => {
    if (id === 'fleet') {
      return stats.pendingBuses > 0
        ? { text: `${stats.pendingBuses} pending`, style: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }
        : { text: String(stats.totalBuses), style: 'bg-slate-800 text-slate-300 border-slate-700' };
    }
    if (id === 'trips') {
      return stats.activeTrips > 0
        ? { text: String(stats.activeTrips), style: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' }
        : { text: '0', style: 'bg-slate-800 text-slate-400 border-slate-700' };
    }
    return null;
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 select-none">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
            <Shield className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-white truncate">
              LankaTransit
            </div>
            <div className="text-[11px] font-semibold text-emerald-400 truncate">
              Control Center
            </div>
          </div>
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Operations
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          const badge = getBadge(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition ${
                active
                  ? 'bg-slate-800/95 text-white shadow-xs ring-1 ring-slate-700'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {badge && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${badge.style}`}
                >
                  {badge.text}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer / System Info */}
      <div className="p-3.5 border-t border-slate-800/80 flex flex-col gap-2.5">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              API Endpoint
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Connected
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-300 truncate mt-1">
            {API_BASE_URL}
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-red-950/60 hover:text-red-300 text-slate-300 border border-slate-800 hover:border-red-900/60 text-xs font-bold flex items-center justify-center gap-2 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Lock Admin Console</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800 min-h-screen sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
