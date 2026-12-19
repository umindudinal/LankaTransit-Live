import { Activity, BadgeCheck, Clock, MessageSquare } from 'lucide-react';

export default function AdminStatsGrid({ stats, activeTrips = [], onNavigate }) {
  const totalRidersOnboard = activeTrips.reduce(
    (sum, trip) => sum + (trip.active_commuters_count || 0),
    0
  );
  const activeIncidentCount = activeTrips.filter((t) => t.incident?.type).length;
  const verifiedPct =
    stats.totalBuses > 0
      ? Math.round((stats.verifiedBuses / stats.totalBuses) * 100)
      : 0;

  const cards = [
    {
      label: 'Pending Approvals',
      value: stats.pendingBuses,
      sub:
        stats.pendingBuses > 0
          ? 'Drivers waiting review'
          : 'Approval queue clear',
      icon: Clock,
      iconBg: stats.pendingBuses > 0 ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-slate-100 text-slate-500 border-slate-200',
      valueColor: stats.pendingBuses > 0 ? 'text-amber-600' : 'text-slate-900',
      action: () => onNavigate?.('fleet', 'PENDING'),
    },
    {
      label: 'Verified Fleet',
      value: stats.verifiedBuses,
      sub: `${verifiedPct}% of ${stats.totalBuses} registered`,
      icon: BadgeCheck,
      iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      valueColor: 'text-emerald-700',
      action: () => onNavigate?.('fleet', 'VERIFIED'),
    },
    {
      label: 'Active Live Trips',
      value: stats.activeTrips,
      sub:
        activeIncidentCount > 0
          ? `${activeIncidentCount} road alert(s) active`
          : `${totalRidersOnboard} commuter(s) sharing`,
      icon: Activity,
      iconBg: 'bg-sky-50 text-sky-600 border-sky-200',
      valueColor: 'text-slate-900',
      action: () => onNavigate?.('trips'),
    },
    {
      label: 'Crowd Votes (24h)',
      value: stats.votesLast24h,
      sub: `${totalRidersOnboard} live onboard now`,
      icon: MessageSquare,
      iconBg: 'bg-violet-50 text-violet-600 border-violet-200',
      valueColor: 'text-slate-900',
      action: () => onNavigate?.('trips'),
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            type="button"
            onClick={card.action}
            className="text-left bg-white hover:border-slate-300 rounded-2xl border border-slate-200 p-4 shadow-xs transition group flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">
                {card.label}
              </div>
              <div className={`text-3xl font-extrabold tracking-tight mt-1.5 ${card.valueColor}`}>
                {card.value}
              </div>
              <div className="text-[11px] font-medium text-slate-500 mt-1.5 truncate">
                {card.sub}
              </div>
            </div>
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition group-hover:scale-105 ${card.iconBg}`}
            >
              <Icon className="w-5 h-5" />
            </div>
          </button>
        );
      })}
    </div>
  );
}
