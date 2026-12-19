import AdminStatsGrid from '../components/AdminStatsGrid';
import CrowdTelemetryCard from '../components/CrowdTelemetryCard';
import RouteFleetChart from '../components/RouteFleetChart';

export default function OverviewPage({ overview, onNavigate }) {
  const { stats, buses = [], activeTrips = [], routes = [] } = overview;

  return (
    <div className="flex flex-col gap-4">
      <AdminStatsGrid
        stats={stats}
        activeTrips={activeTrips}
        onNavigate={onNavigate}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <RouteFleetChart
            routes={routes}
            buses={buses}
            activeTrips={activeTrips}
            onSelectRoute={(routeCode) => onNavigate('fleet', 'ALL', routeCode)}
          />
        </div>
        <div className="xl:col-span-5">
          <CrowdTelemetryCard
            activeTrips={activeTrips}
            onOpenTrips={() => onNavigate('trips')}
          />
        </div>
      </div>
    </div>
  );
}
