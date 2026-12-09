function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

function pointInPolygon(point, polygon) {
  if (!polygon || polygon.length < 3) return false;
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function routeIntersectsHazards(waypoints = [], hazardZones = [], blockedRoads = []) {
  const hits = [];
  for (const wp of waypoints) {
    for (const hz of hazardZones) {
      if (pointInPolygon(wp, hz.coordinates)) {
        hits.push(`Hazard zone: ${hz.name} (${hz.severity})`);
      }
    }
    for (const br of blockedRoads) {
      if (br.active && haversineDistanceKm(wp[0], wp[1], br.latitude, br.longitude) <= 1.2) {
        hits.push(`Blocked road: ${br.roadName}`);
      }
    }
  }
  return [...new Set(hits)];
}

function computePriorityScore(emergency, options = {}) {
  const weights = options.weights || {
    severity: 30,
    population: 25,
    shortage: 20,
    weatherRisk: 15,
    accessibility: 10,
  };

  const severityMap = { Low: 25, Medium: 55, High: 80, Critical: 100 };
  const normSeverity = severityMap[emergency.severity] || 50;
  const normPop = Math.min(100, Math.round(((emergency.affectedPopulation || 0) / 25000) * 100));
  const normShortage = Math.min(100, Math.max(0, options.shortagePct ?? 45));
  const normWeather = Math.min(100, Math.max(0, options.weatherRiskScore ?? 40));
  const activeBlockCount = (emergency.blockedRoads || []).filter((b) => b.active).length;
  const hazardCount = (emergency.hazardZones || []).length;
  const normAccess = Math.min(100, activeBlockCount * 25 + hazardCount * 20);

  const totalWeight =
    weights.severity + weights.population + weights.shortage + weights.weatherRisk + weights.accessibility || 100;

  const score = Math.round(
    (normSeverity * weights.severity +
      normPop * weights.population +
      normShortage * weights.shortage +
      normWeather * weights.weatherRisk +
      normAccess * weights.accessibility) /
      totalWeight
  );

  return {
    priorityScore: Math.min(100, Math.max(0, score)),
    priorityFactors: {
      severity: normSeverity,
      population: normPop,
      shortage: normShortage,
      weatherRisk: normWeather,
      accessibility: normAccess,
    },
  };
}

module.exports = {
  haversineDistanceKm,
  pointInPolygon,
  routeIntersectsHazards,
  computePriorityScore,
};
