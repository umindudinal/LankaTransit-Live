const supabase = require('../config/supabase');
const { getRouteGeometry } = require('../services/routeGeometryService');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run() {
  const forceRefresh = process.argv.includes('--force');
  const { data: routes, error } = await supabase
    .from('routes')
    .select('id, route_code, name')
    .order('route_code', { ascending: true });

  if (error) throw new Error(error.message);

  for (const r of routes || []) {
    const result = await getRouteGeometry(r.id, { forceRefresh });
    console.log(
      `Route ${r.route_code} (${r.name}): ${result?.roadGeometry?.length || 0} polyline points [source: ${result?.source}]`
    );
    if (result?.source === 'osrm') {
      await sleep(500);
    }
  }

  console.log('Done caching route geometries!');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Cache script failed:', err.message);
    process.exit(1);
  });
