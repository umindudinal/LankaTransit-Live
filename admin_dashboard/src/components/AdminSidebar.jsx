import {
  Activity,
  Bus,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Shield,
  X,
} from 'lucide-react';
import { API_BASE_URL } from '../config';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'map', label: 'Live Map', icon: MapIcon },
  { id: 'fleet', label: 'Fleet Registry', icon: Bus },
  { id: 'trips', label: 'Live Trips', icon: Activity },
  { id: 'routes', label: 'Routes', icon: MapPin },
];

export default function AdminSidebar({
  activeSection,
  onSelectSection,
  stats,
  adminUser,
  mobileOpen,
  onCloseMobile,
  onSignOut,
}) {
  const getBadge = (id) => {
    if (id === 'fleet') {
      return stats.pendingBuses > 0
        ? {
            text: `${stats.pendingBuses} pending`,
            activeStyle: 'bg-amber-400/20 text-amber-200',
            idleStyle: 'bg-amber-50 text-amber-800 border border-amber-200',
          }
        : {
            text: String(stats.totalBuses),
            activeStyle: 'bg-white/15 text-white',
            idleStyle: 'bg-slate-100 text-slate-600 border border-slate-200',
          };
    }
    if (id === 'trips') {
      return stats.activeTrips > 0
        ? {
            text: String(stats.activeTrips),
            activeStyle: 'bg-emerald-400/20 text-emerald-200',
            idleStyle: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
          }
        : {
            text: '0',
            activeStyle: 'bg-white/15 text-white',
            idleStyle: 'bg-slate-100 text-slate-500 border border-slate-200',
          };
    }
    return null;
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white text-slate-900 select-none">
      {/* Brand Header — matches web_dashboard & driver_dashboard */}
      <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900 truncate">
              LankaTransit
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Admin • Operations</span>
            </div>
          </div>
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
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
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-white' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {badge && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    active ? badge.activeStyle : badge.idleStyle
                  }`}
                >
                  {badge.text}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer / Admin Profile & Sign Out */}
      <div className="p-3.5 border-t border-slate-200 flex flex-col gap-2.5">
        {adminUser && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <div className="text-xs font-extrabold text-slate-900 truncate">
              {adminUser.fullName || 'Administrator'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {adminUser.email}
            </div>
          </div>
        )}

        <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500">
            <span>Backend Server</span>
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Live
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-700 truncate mt-0.5">
            {API_BASE_URL}
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-60 shrink-0 border-r border-slate-200 bg-white min-h-screen sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-900/40"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 border-r border-slate-200 shadow-xl bg-white">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
