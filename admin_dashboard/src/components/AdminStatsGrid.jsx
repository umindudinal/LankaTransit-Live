export default function AdminStatsGrid({ stats }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
        <div className="text-[11px] font-semibold text-slate-500">
          Pending Approvals
        </div>
        <div className="text-2xl font-extrabold text-amber-600 mt-1">
          {stats.pendingBuses}
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
        <div className="text-[11px] font-semibold text-slate-500">
          Verified Buses
        </div>
        <div className="text-2xl font-extrabold text-emerald-700 mt-1">
          {stats.verifiedBuses}
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
        <div className="text-[11px] font-semibold text-slate-500">
          Live Trips Now
        </div>
        <div className="text-2xl font-extrabold text-slate-900 mt-1">
          {stats.activeTrips}
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
        <div className="text-[11px] font-semibold text-slate-500">
          Crowd Votes (24h)
        </div>
        <div className="text-2xl font-extrabold text-slate-900 mt-1">
          {stats.votesLast24h}
        </div>
      </div>
    </div>
  );
}
