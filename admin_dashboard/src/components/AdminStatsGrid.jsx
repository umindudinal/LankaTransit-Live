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
          ? 'Awaiting verification'
          : 'No pending buses',
      valueColor: stats.pendingBuses > 0 ? 'text-amber-600' : 'text-slate-900',
      action: () => onNavigate?.('fleet', 'PENDING'),
    },
    {
      label: 'Verified Buses',
      value: stats.verifiedBuses,
      sub: `${verifiedPct}% of ${stats.totalBuses} registered`,
      valueColor: 'text-emerald-700',
      action: () => onNavigate?.('fleet', 'VERIFIED'),
    },
    {
      label: 'Live Trips Now',
      value: stats.activeTrips,
      sub:
        activeIncidentCount > 0
          ? `${activeIncidentCount} road alert(s) active`
          : `${totalRidersOnboard} commuter(s) onboard`,
      valueColor: 'text-slate-900',
      action: () => onNavigate?.('trips'),
    },
    {
      label: 'Crowd Votes (24h)',
      value: stats.votesLast24h,
      sub: `${totalRidersOnboard} live sharing GPS`,
      valueColor: 'text-slate-900',
      action: () => onNavigate?.('trips'),
    },
  ];

  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {cards.map((card) => (
        <button
          key={card.label}
          type="button"
          onClick={card.action}
          className="text-left bg-white hover:border-slate-300 rounded-2xl border border-slate-200 p-4 shadow-xs transition"
        >
          <div className="text-[11px] font-semibold text-slate-500">
            {card.label}
          </div>
          <div className={`text-2xl font-extrabold mt-1 ${card.valueColor}`}>
            {card.value}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {card.sub}
          </div>
        </button>
      ))}
    </div>
  );
}
