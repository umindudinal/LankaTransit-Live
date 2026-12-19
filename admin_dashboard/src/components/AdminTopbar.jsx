import { Menu, Plus, RefreshCw } from 'lucide-react';

const SECTION_META = {
  overview: {
    title: 'Overview',
    subtitle: 'Fleet verification queue, active buses & crowd summary',
  },
  map: {
    title: 'Live Map & Routes',
    subtitle: 'Interactive Colombo routes, stops & live GPS bus locations',
  },
  fleet: {
    title: 'Fleet Registry',
    subtitle: 'Approve self-registered drivers or add verified buses',
  },
  trips: {
    title: 'Live Trips',
    subtitle: 'Active bus telemetry, incidents & trip moderation',
  },
  routes: {
    title: 'Routes',
    subtitle: 'Colombo bus corridors & assigned fleet status',
  },
};

export default function AdminTopbar({
  activeSection,
  loading,
  autoRefresh,
  realtimeActive,
  lastSyncedLabel,
  onToggleAutoRefresh,
  onOpenMobileMenu,
  onRefresh,
  onOpenAddBus,
}) {
  const meta = SECTION_META[activeSection] || SECTION_META.overview;

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {meta.title}
              </h1>
              {lastSyncedLabel && (
                <span className="hidden md:inline-flex text-[11px] font-medium text-slate-400">
                  • Updated {lastSyncedLabel}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate hidden sm:block">
              {meta.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
              autoRefresh
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <span className="hidden sm:inline">
              {!autoRefresh
                ? 'Paused'
                : realtimeActive
                  ? 'Live • Realtime'
                  : 'Live • 1s'}
            </span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddBus}
            className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Bus</span>
          </button>
        </div>
      </div>
    </header>
  );
}
