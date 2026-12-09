import { useEffect, useState } from 'react';
import { CloudRain, Wind, Droplets, Thermometer, RefreshCw, AlertTriangle } from 'lucide-react';
import api from '../../services/api';

export default function WeatherMonitoringSection({ emergencies }) {
  const [selectedEmgId, setSelectedEmgId] = useState(emergencies[0]?._id || '');
  const [weather, setWeather] = useState(null);
  const [refreshMinutes, setRefreshMinutes] = useState(5);
  const [loading, setLoading] = useState(false);

  const selectedEmg = emergencies.find((e) => e._id === selectedEmgId) || emergencies[0];

  const fetchWeather = async (notify = false) => {
    setLoading(true);
    try {
      const lat = selectedEmg?.latitude ?? 17.385;
      const lng = selectedEmg?.longitude ?? 78.4867;
      const name = selectedEmg?.location || 'Hyderabad Command Zone';
      const res = await api.get('/dashboard/weather', {
        params: { lat, lng, name, notify: notify ? 'true' : 'false' },
      });
      setWeather(res.data.weather);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather(false);
    const id = setInterval(() => fetchWeather(false), Math.max(1, refreshMinutes) * 60 * 1000);
    return () => clearInterval(id);
  }, [selectedEmgId, refreshMinutes]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Weather Monitoring & Risk Advisories</h2>
          <p className="text-xs text-slate-500">
            Weather data alone does not confirm that a road is flooded or closed. Always verify field roadblock reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEmg?._id || ''}
            onChange={(e) => setSelectedEmgId(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
          >
            {emergencies.map((e) => (
              <option key={e._id} value={e._id}>
                {e.emergencyId} — {e.location}
              </option>
            ))}
          </select>
          <select
            value={refreshMinutes}
            onChange={(e) => setRefreshMinutes(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
          >
            <option value={1}>Auto-refresh: 1 min</option>
            <option value={5}>Auto-refresh: 5 min</option>
            <option value={15}>Auto-refresh: 15 min</option>
          </select>
          <button
            onClick={() => fetchWeather(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Now
          </button>
        </div>
      </div>

      {weather && (
        <>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  weather.isSimulated ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                Source: {weather.source}
              </span>
              <p className="text-xs text-slate-500 mt-1.5">
                Location: <strong>{weather.locationName}</strong> | Updated: {new Date(weather.updatedAt).toLocaleString()}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Weather Risk Indicator</span>
              <p
                className={`text-lg font-extrabold ${
                  weather.riskLevel === 'Critical'
                    ? 'text-red-600'
                    : weather.riskLevel === 'High'
                    ? 'text-orange-600'
                    : 'text-emerald-700'
                }`}
              >
                {weather.riskLevel} ({weather.riskScore}/100)
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs text-slate-500 flex items-center gap-1.5"><Thermometer className="w-4 h-4 text-rose-500" /> Temperature</p>
              <p className="text-2xl font-extrabold mt-1">{weather.current.tempC}°C</p>
              <p className="text-xs text-slate-500 mt-0.5 capitalize">{weather.current.condition}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs text-slate-500 flex items-center gap-1.5"><CloudRain className="w-4 h-4 text-blue-500" /> Rainfall (1h)</p>
              <p className="text-2xl font-extrabold mt-1">{weather.current.rainfallMm1h} mm</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs text-slate-500 flex items-center gap-1.5"><Wind className="w-4 h-4 text-cyan-600" /> Wind Speed</p>
              <p className="text-2xl font-extrabold mt-1">{weather.current.windSpeedMs} m/s</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200">
              <p className="text-xs text-slate-500 flex items-center gap-1.5"><Droplets className="w-4 h-4 text-indigo-500" /> Humidity</p>
              <p className="text-2xl font-extrabold mt-1">{weather.current.humidity}%</p>
            </div>
          </div>

          {weather.alerts?.length > 0 && (
            <div className="space-y-2">
              {weather.alerts.map((a, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-950">{a.title} ({a.level})</p>
                    <p className="text-amber-800">{a.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Short-Range Forecast</h3>
            <div className="grid sm:grid-cols-4 gap-3">
              {(weather.forecast || []).map((f, i) => (
                <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <p className="font-bold text-slate-700">{new Date(f.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                  <p className="text-slate-900 font-semibold">{f.tempC}°C — {f.condition}</p>
                  <p className="text-slate-500">Rain: {f.rainfallMm3h} mm | Wind: {f.windSpeedMs} m/s</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
