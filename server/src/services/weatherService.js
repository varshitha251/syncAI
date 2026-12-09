const axios = require('axios');

const weatherCache = new Map();

function buildSimulatedWeather(lat, lng, locationName = 'Target Zone') {
  const isCoastal = lng > 80.0 && lat < 19.0;
  const isFloodProne = Math.abs(lat - 17.385) < 0.3 && Math.abs(lng - 78.4867) < 0.3;

  const current = isCoastal
    ? {
        tempC: 27.4,
        feelsLikeC: 30.8,
        humidity: 88,
        windSpeedMs: 18.6,
        rainfallMm1h: 24.5,
        condition: 'Heavy Cyclonic Rain & Squalls',
        icon: '11d',
      }
    : isFloodProne
    ? {
        tempC: 25.2,
        feelsLikeC: 27.9,
        humidity: 91,
        windSpeedMs: 11.4,
        rainfallMm1h: 32.0,
        condition: 'Heavy Monsoon Downpour',
        icon: '10d',
      }
    : {
        tempC: 28.6,
        feelsLikeC: 31.2,
        humidity: 79,
        windSpeedMs: 8.2,
        rainfallMm1h: 12.4,
        condition: 'Moderate Rain Showers',
        icon: '10d',
      };

  const now = Date.now();
  const forecast = [1, 2, 3, 4].map((step) => ({
    time: new Date(now + step * 3 * 3600 * 1000).toISOString(),
    tempC: Number((current.tempC - step * 0.4).toFixed(1)),
    humidity: Math.min(96, current.humidity + step),
    windSpeedMs: Number((current.windSpeedMs + (step === 1 ? 1.5 : -0.6)).toFixed(1)),
    rainfallMm3h: Number((current.rainfallMm1h * (2.6 - step * 0.3)).toFixed(1)),
    condition: step <= 2 ? current.condition : 'Scattered Showers',
  }));

  return assessWeatherRisk({
    locationName,
    latitude: lat,
    longitude: lng,
    current,
    forecast,
    source: 'Simulated Meteorological Dataset (API Key Not Configured / Fallback)',
    isSimulated: true,
    updatedAt: new Date().toISOString(),
  });
}

function assessWeatherRisk(payload) {
  const { current } = payload;
  const alerts = [];
  let riskScore = 20;

  if (current.rainfallMm1h >= 25) {
    riskScore += 45;
    alerts.push({
      level: 'Critical',
      title: 'Extreme Rainfall Warning',
      detail: `Rainfall at ${current.rainfallMm1h} mm/h. Elevated flash-flooding risk; verify road status before dispatch.`,
    });
  } else if (current.rainfallMm1h >= 10) {
    riskScore += 25;
    alerts.push({
      level: 'High',
      title: 'Heavy Rainfall Advisory',
      detail: `Rainfall at ${current.rainfallMm1h} mm/h. Expect reduced visibility and slippery corridors.`,
    });
  }

  if (current.windSpeedMs >= 16) {
    riskScore += 30;
    alerts.push({
      level: 'Critical',
      title: 'Severe Gale / Wind Warning',
      detail: `Wind speed at ${current.windSpeedMs} m/s. High-profile trucks and bikes face stability hazards.`,
    });
  } else if (current.windSpeedMs >= 10) {
    riskScore += 15;
    alerts.push({
      level: 'Moderate',
      title: 'Strong Wind Caution',
      detail: `Sustained winds at ${current.windSpeedMs} m/s.`,
    });
  }

  if (current.humidity >= 90) riskScore += 5;

  riskScore = Math.min(100, riskScore);
  const riskLevel =
    riskScore >= 75 ? 'Critical' : riskScore >= 50 ? 'High' : riskScore >= 30 ? 'Moderate' : 'Low';

  return {
    ...payload,
    riskScore,
    riskLevel,
    alerts,
    disclaimer:
      'Weather risk indicators are advisory only. Weather data alone does not confirm road flooding or closure.',
  };
}

async function getWeatherForLocation(lat, lng, locationName = 'Emergency Zone') {
  const key = `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
  const apiKey = process.env.OPENWEATHER_API_KEY && process.env.OPENWEATHER_API_KEY.trim();

  if (!apiKey) {
    const sim = buildSimulatedWeather(lat, lng, locationName);
    weatherCache.set(key, sim);
    return sim;
  }

  try {
    const [curRes, fcRes] = await Promise.all([
      axios.get('https://api.openweathermap.org/data/2.5/weather', {
        params: { lat, lon: lng, appid: apiKey, units: 'metric' },
        timeout: 6000,
      }),
      axios.get('https://api.openweathermap.org/data/2.5/forecast', {
        params: { lat, lon: lng, appid: apiKey, units: 'metric', cnt: 5 },
        timeout: 6000,
      }),
    ]);

    const c = curRes.data;
    const current = {
      tempC: c.main?.temp ?? 28,
      feelsLikeC: c.main?.feels_like ?? 30,
      humidity: c.main?.humidity ?? 75,
      windSpeedMs: c.wind?.speed ?? 5,
      rainfallMm1h: c.rain?.['1h'] ?? c.rain?.['3h'] ?? 0,
      condition: c.weather?.[0]?.description || 'Clear',
      icon: c.weather?.[0]?.icon || '01d',
    };

    const forecast = (fcRes.data?.list || []).slice(0, 4).map((item) => ({
      time: new Date(item.dt * 1000).toISOString(),
      tempC: item.main?.temp ?? 28,
      humidity: item.main?.humidity ?? 75,
      windSpeedMs: item.wind?.speed ?? 5,
      rainfallMm3h: item.rain?.['3h'] ?? 0,
      condition: item.weather?.[0]?.description || 'Clouds',
    }));

    const result = assessWeatherRisk({
      locationName: c.name || locationName,
      latitude: lat,
      longitude: lng,
      current,
      forecast,
      source: 'OpenWeatherMap Live API',
      isSimulated: false,
      updatedAt: new Date().toISOString(),
    });
    weatherCache.set(key, result);
    return result;
  } catch (err) {
    const cached = weatherCache.get(key);
    if (cached) {
      return {
        ...cached,
        source: 'Cached Weather Snapshot (OpenWeatherMap API Unavailable)',
        isSimulated: true,
        apiError: err.message,
      };
    }
    return {
      ...buildSimulatedWeather(lat, lng, locationName),
      source: 'Simulated Weather Fallback (OpenWeatherMap API Unavailable)',
      apiError: err.message,
    };
  }
}

module.exports = { getWeatherForLocation, assessWeatherRisk };
