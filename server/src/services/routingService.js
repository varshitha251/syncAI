const axios = require('axios');
const { haversineDistanceKm, routeIntersectsHazards } = require('../utils/geo');

function buildPolygonAvoidanceGeoJSON(hazardZones = []) {
  const polygons = hazardZones
    .filter((hz) => hz.coordinates && hz.coordinates.length >= 3)
    .map((hz) => {
      const ring = hz.coordinates.map(([lat, lng]) => [lng, lat]);
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
      return [ring];
    });
  if (!polygons.length) return null;
  return { type: 'MultiPolygon', coordinates: polygons };
}

function buildCurvedWaypoints(startLat, startLng, endLat, endLng, offsetSign = 0, offsetMag = 0.025) {
  const steps = 8;
  const pts = [];
  const dLat = endLat - startLat;
  const dLng = endLng - startLng;
  const len = Math.hypot(dLat, dLng) || 1;
  const perpLat = (-dLng / len) * offsetMag * offsetSign;
  const perpLng = (dLat / len) * offsetMag * offsetSign;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const arch = Math.sin(t * Math.PI);
    pts.push([
      Number((startLat + dLat * t + perpLat * arch).toFixed(5)),
      Number((startLng + dLng * t + perpLng * arch).toFixed(5)),
    ]);
  }
  return pts;
}

// Simulation Road Network Graph + Dijkstra for Academic Demo
function runSimulationDijkstra(start, end, hazardZones = [], blockedRoads = []) {
  const midLat = (start.lat + end.lat) / 2;
  const midLng = (start.lng + end.lng) / 2;
  const span = Math.max(0.03, Math.hypot(end.lat - start.lat, end.lng - start.lng) * 0.25);

  const nodes = {
    START: [start.lat, start.lng],
    NORTH_BYPASS: [Number((midLat + span).toFixed(5)), Number((midLng - span * 0.4).toFixed(5))],
    CORE_CORRIDOR: [Number(midLat.toFixed(5)), Number(midLng.toFixed(5))],
    SOUTH_BYPASS: [Number((midLat - span).toFixed(5)), Number((midLng + span * 0.4).toFixed(5))],
    EAST_RING: [Number((midLat + span * 0.35).toFixed(5)), Number((midLng + span * 0.9).toFixed(5))],
    END: [end.lat, end.lng],
  };

  const rawEdges = [
    ['START', 'CORE_CORRIDOR'],
    ['CORE_CORRIDOR', 'END'],
    ['START', 'NORTH_BYPASS'],
    ['NORTH_BYPASS', 'END'],
    ['START', 'SOUTH_BYPASS'],
    ['SOUTH_BYPASS', 'END'],
    ['NORTH_BYPASS', 'EAST_RING'],
    ['EAST_RING', 'END'],
    ['SOUTH_BYPASS', 'EAST_RING'],
  ];

  const adjacency = {};
  Object.keys(nodes).forEach((k) => (adjacency[k] = []));

  const blockedEdgeDescriptions = [];

  for (const [u, v] of rawEdges) {
    const seg = [nodes[u], [(nodes[u][0] + nodes[v][0]) / 2, (nodes[u][1] + nodes[v][1]) / 2], nodes[v]];
    const hits = routeIntersectsHazards(seg, hazardZones, blockedRoads);
    const dist = haversineDistanceKm(nodes[u][0], nodes[u][1], nodes[v][0], nodes[v][1]);
    if (hits.length > 0) {
      blockedEdgeDescriptions.push(`${u}->${v} excluded (${hits.join('; ')})`);
      continue;
    }
    adjacency[u].push({ to: v, weight: dist });
  }

  // Dijkstra
  const distMap = {};
  const prev = {};
  const unvisited = new Set(Object.keys(nodes));
  Object.keys(nodes).forEach((k) => (distMap[k] = Infinity));
  distMap.START = 0;

  while (unvisited.size > 0) {
    let curr = null;
    for (const n of unvisited) {
      if (curr === null || distMap[n] < distMap[curr]) curr = n;
    }
    if (!curr || distMap[curr] === Infinity || curr === 'END') break;
    unvisited.delete(curr);

    for (const edge of adjacency[curr]) {
      const alt = distMap[curr] + edge.weight;
      if (alt < distMap[edge.to]) {
        distMap[edge.to] = alt;
        prev[edge.to] = curr;
      }
    }
  }

  if (distMap.END === Infinity) {
    return {
      found: false,
      graphNodes: nodes,
      blockedEdgeDescriptions,
      waypoints: [],
      distanceKm: 0,
      pathNames: [],
    };
  }

  const pathNames = [];
  let step = 'END';
  while (step) {
    pathNames.unshift(step);
    step = prev[step];
  }

  const waypoints = pathNames.map((n) => nodes[n]);
  return {
    found: true,
    graphNodes: nodes,
    blockedEdgeDescriptions,
    waypoints,
    distanceKm: Number(distMap.END.toFixed(2)),
    pathNames,
  };
}

function scoreRoute({ distanceKm, estimatedTimeMin, hazardHits, vehicleType = 'Van', weights }) {
  const w = weights || { distance: 35, travelTime: 25, hazardExposure: 25, vehicleSuitability: 15 };
  const totalW = w.distance + w.travelTime + w.hazardExposure + w.vehicleSuitability || 100;

  const distScore = Math.max(0, 100 - distanceKm * 1.4);
  const timeScore = Math.max(0, 100 - estimatedTimeMin * 0.9);
  const hazardScore = hazardHits.length === 0 ? 100 : 0;
  const vehicleScoreMap = { Truck: 82, 'Mini Truck': 90, Van: 95, Car: 85, Bike: 75 };
  const vehicleScore = vehicleScoreMap[vehicleType] || 85;

  const composite =
    (distScore * w.distance +
      timeScore * w.travelTime +
      hazardScore * w.hazardExposure +
      vehicleScore * w.vehicleSuitability) /
    totalW;

  return Number(composite.toFixed(1));
}

async function calculateRoutes({
  origin,
  destination,
  hazardZones = [],
  blockedRoads = [],
  vehicleType = 'Van',
  weatherRiskScore = 30,
  routeWeights,
  useSimulationGraph = false,
}) {
  const candidates = [];
  const apiKey = process.env.OPENROUTESERVICE_API_KEY && process.env.OPENROUTESERVICE_API_KEY.trim();

  if (apiKey && !useSimulationGraph) {
    try {
      const avoidPolygons = buildPolygonAvoidanceGeoJSON(hazardZones);
      const body = {
        coordinates: [
          [origin.lng, origin.lat],
          [destination.lng, destination.lat],
        ],
        alternative_routes: { target_count: 2, weight_factor: 1.4 },
      };
      if (avoidPolygons) {
        body.options = { avoid_polygons: avoidPolygons };
      }
      const res = await axios.post(
        'https://api.openrouteservice.org/v2/directions/driving-car/geojson',
        body,
        {
          headers: { Authorization: apiKey, 'Content-Type': 'application/json' },
          timeout: 8000,
        }
      );

      const features = res.data?.features || [];
      features.forEach((feat, idx) => {
        const coords = (feat.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
        const summary = feat.properties?.summary || {};
        const distKm = Number(((summary.distance || 0) / 1000).toFixed(2));
        const timeMin = Math.round((summary.duration || 0) / 60);
        const hits = routeIntersectsHazards(coords, hazardZones, blockedRoads);
        candidates.push({
          routeName: idx === 0 ? 'ORS Primary Corridor' : `ORS Alternative ${idx}`,
          distanceKm: distKm,
          estimatedTimeMin: timeMin,
          waypoints: coords,
          source: 'OpenRouteService API (Hazard-Validated)',
          hazardHits: hits,
          avoidsHazards: hits.length === 0,
        });
      });
    } catch (err) {
      // Fall through cleanly to simulation / deterministic corridor solver
      console.warn('[Routing] OpenRouteService fallback activated:', err.message);
    }
  }

  // Always run simulation Dijkstra + bypass corridors as deterministic fallback or alternatives
  const dijkstra = runSimulationDijkstra(origin, destination, hazardZones, blockedRoads);
  if (dijkstra.found) {
    const speedKmph = weatherRiskScore >= 70 ? 26 : 36;
    const estMin = Math.max(8, Math.round((dijkstra.distanceKm / speedKmph) * 60));
    candidates.push({
      routeName: `Dijkstra Optimal (${dijkstra.pathNames.join(' → ')})`,
      distanceKm: dijkstra.distanceKm,
      estimatedTimeMin: estMin,
      waypoints: dijkstra.waypoints,
      source: 'Dijkstra Road Network Solver',
      hazardHits: [],
      avoidsHazards: true,
      graphDetails: dijkstra,
    });
  }

  // Generate bypass candidate arcs and validate geometry against hazards/blocked roads
  const offsets = [
    { name: 'Direct Arterial Corridor', sign: 0, mag: 0 },
    { name: 'Northern Relief Bypass', sign: 1, mag: 0.032 },
    { name: 'Southern Outer Ring Bypass', sign: -1, mag: 0.035 },
  ];

  for (const off of offsets) {
    const wps = buildCurvedWaypoints(origin.lat, origin.lng, destination.lat, destination.lng, off.sign, off.mag);
    let distKm = 0;
    for (let i = 1; i < wps.length; i++) {
      distKm += haversineDistanceKm(wps[i - 1][0], wps[i - 1][1], wps[i][0], wps[i][1]);
    }
    distKm = Number((distKm * 1.18).toFixed(2));
    const speedKmph = weatherRiskScore >= 70 ? 25 : 35;
    const estMin = Math.max(6, Math.round((distKm / speedKmph) * 60));
    const hits = routeIntersectsHazards(wps, hazardZones, blockedRoads);
    candidates.push({
      routeName: off.name,
      distanceKm: distKm,
      estimatedTimeMin: estMin,
      waypoints: wps,
      source: 'Hazard-Validated Corridor Model',
      hazardHits: hits,
      avoidsHazards: hits.length === 0,
    });
  }

  const validRoutes = [];
  const rejectedRoutes = [];

  for (const c of candidates) {
    const routeScore = scoreRoute({
      distanceKm: c.distanceKm,
      estimatedTimeMin: c.estimatedTimeMin,
      hazardHits: c.hazardHits,
      vehicleType,
      weights: routeWeights,
    });

    const warnings = [
      'Advisory recommendation only — algorithmically computed routes are never guaranteed safe on the ground.',
    ];
    if (weatherRiskScore >= 65) {
      warnings.push('Elevated weather risk: exercise caution for waterlogging or crosswinds.');
    }

    const formatted = {
      routeName: c.routeName,
      distanceKm: c.distanceKm,
      estimatedTimeMin: c.estimatedTimeMin,
      score: routeScore,
      waypoints: c.waypoints,
      source: c.source,
      avoidsHazards: c.avoidsHazards,
      warnings,
      explanation: c.avoidsHazards
        ? `Selected ${c.routeName} (${c.distanceKm} km, ~${c.estimatedTimeMin} min, score ${routeScore}/100) — avoids known blocked roads and hazard polygons.`
        : `Rejected ${c.routeName} due to intersection with: ${c.hazardHits.join(', ')}.`,
      graphDetails: c.graphDetails || null,
    };

    if (c.avoidsHazards) {
      validRoutes.push(formatted);
    } else {
      rejectedRoutes.push(formatted);
    }
  }

  validRoutes.sort((a, b) => b.score - a.score);

  if (validRoutes.length === 0) {
    return {
      recommendedRoute: null,
      alternativeRoutes: [],
      rejectedRoutes,
      manualAssessmentRequired: true,
      message:
        'No acceptable hazard-free route found. Coordinator manual assessment and local authority verification required.',
    };
  }

  return {
    recommendedRoute: validRoutes[0],
    alternativeRoutes: validRoutes.slice(1, 3),
    rejectedRoutes,
    manualAssessmentRequired: false,
    message: validRoutes[0].explanation,
  };
}

module.exports = { calculateRoutes, runSimulationDijkstra };
