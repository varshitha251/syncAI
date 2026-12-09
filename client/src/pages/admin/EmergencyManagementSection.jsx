import { useMemo, useState } from 'react';
import { Plus, Search, ShieldAlert, Cpu, SlidersHorizontal, AlertOctagon } from 'lucide-react';
import api from '../../services/api';

const EMERGENCY_TYPES = [
  'Flood',
  'Cyclone',
  'Earthquake',
  'Landslide',
  'Heavy rainfall',
  'Fire',
  'Supply chain disruption',
  'Other emergencies',
];

export default function EmergencyManagementSection({ emergencies, onRefresh, onRunAI }) {
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState('priorityScore');
  const [showForm, setShowForm] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [overrideScore, setOverrideScore] = useState(85);
  const [overrideReason, setOverrideReason] = useState('');

  const [form, setForm] = useState({
    title: '',
    type: 'Flood',
    description: '',
    location: '',
    district: 'Hyderabad',
    state: 'Telangana',
    latitude: 17.385,
    longitude: 78.4867,
    affectedPopulation: 5000,
    severity: 'High',
    waterQty: 500,
    foodQty: 800,
    medQty: 100,
  });

  const filtered = useMemo(() => {
    return emergencies
      .filter((e) => {
        if (severityFilter !== 'All' && e.severity !== severityFilter) return false;
        if (statusFilter !== 'All' && e.status !== statusFilter) return false;
        if (
          search &&
          !`${e.emergencyId} ${e.title} ${e.location} ${e.district}`.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priorityScore') return (b.priorityScore || 0) - (a.priorityScore || 0);
        if (sortBy === 'affectedPopulation') return (b.affectedPopulation || 0) - (a.affectedPopulation || 0);
        return new Date(b.reportedAt) - new Date(a.reportedAt);
      });
  }, [emergencies, search, severityFilter, statusFilter, sortBy]);

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post('/emergencies', {
      title: form.title,
      type: form.type,
      description: form.description,
      location: form.location,
      district: form.district,
      state: form.state,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      affectedPopulation: Number(form.affectedPopulation),
      severity: form.severity,
      requiredSupplies: [
        { category: 'Drinking water', itemName: 'Drinking Water Cans', quantity: Number(form.waterQty), unit: 'cans' },
        { category: 'Food packets', itemName: 'Meal Packets', quantity: Number(form.foodQty), unit: 'packets' },
        { category: 'First aid kits', itemName: 'First Aid Kits', quantity: Number(form.medQty), unit: 'kits' },
      ],
    });
    setShowForm(false);
    setForm({ ...form, title: '', description: '', location: '' });
    onRefresh();
  };

  const updateStatus = async (id, status) => {
    await api.put(`/emergencies/${id}`, { status });
    onRefresh();
  };

  const submitOverride = async (e) => {
    e.preventDefault();
    if (!overrideTarget) return;
    await api.put(`/emergencies/${overrideTarget._id}`, {
      priorityOverrideScore: Number(overrideScore),
      priorityOverrideReason: overrideReason,
    });
    setOverrideTarget(null);
    setOverrideReason('');
    onRefresh();
  };

  const addQuickRoadblock = async (emg) => {
    const roadName = window.prompt('Enter blocked road or bridge name:');
    if (!roadName) return;
    const reason = window.prompt('Enter blockage reason:', 'Floodwater / Debris obstruction') || 'Blocked';
    await api.post(`/emergencies/${emg._id}/roadblock`, {
      roadName,
      reason,
      latitude: emg.latitude + 0.005,
      longitude: emg.longitude - 0.005,
    });
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Emergency Incident Management</h2>
          <p className="text-xs text-slate-500">
            Academic decision-support triage model (0–100 priority score). Not an official government triage standard.
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
        >
          <Plus className="w-4 h-4" /> {showForm ? 'Close Form' : 'Report New Emergency'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-bold text-sm text-slate-900">Create Emergency Incident</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Emergency Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            >
              {EMERGENCY_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Locality / Sector"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <input
              type="text"
              required
              placeholder="District"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <input
              type="text"
              required
              placeholder="State"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <input
              type="number"
              step="any"
              required
              placeholder="Latitude"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <input
              type="number"
              step="any"
              required
              placeholder="Longitude"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            >
              {['Low', 'Medium', 'High', 'Critical'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input
              type="number"
              required
              placeholder="Affected Population"
              value={form.affectedPopulation}
              onChange={(e) => setForm({ ...form, affectedPopulation: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <input
              type="number"
              placeholder="Water Cans Needed"
              value={form.waterQty}
              onChange={(e) => setForm({ ...form, waterQty: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
            <input
              type="number"
              placeholder="Food Packets Needed"
              value={form.foodQty}
              onChange={(e) => setForm({ ...form, foodQty: e.target.value })}
              className="px-3 py-2 text-xs rounded-xl border border-slate-300"
            />
          </div>
          <textarea
            required
            rows={2}
            placeholder="Incident situation description..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
            Publish Incident
          </button>
        </form>
      )}

      {/* Search & Filters */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search ID, title, district..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300"
          />
        </div>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-300"
        >
          <option value="All">All Severities</option>
          {['Critical', 'High', 'Medium', 'Low'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-300"
        >
          <option value="All">All Statuses</option>
          {['Reported', 'Under Assessment', 'Relief In Progress', 'Resolved'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-300"
        >
          <option value="priorityScore">Sort: Priority Score</option>
          <option value="affectedPopulation">Sort: Population</option>
          <option value="reportedAt">Sort: Latest Reported</option>
        </select>
      </div>

      {/* Override Modal */}
      {overrideTarget && (
        <form onSubmit={submitOverride} className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-indigo-950">
            Override Priority Score for {overrideTarget.emergencyId}
          </h4>
          <div className="flex flex-wrap gap-3">
            <input
              type="number"
              min="0"
              max="100"
              required
              value={overrideScore}
              onChange={(e) => setOverrideScore(e.target.value)}
              className="w-28 px-3 py-2 text-xs rounded-xl border border-indigo-300 bg-white"
            />
            <input
              type="text"
              required
              placeholder="Recorded override justification..."
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-indigo-300 bg-white"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
              Apply Override
            </button>
            <button type="button" onClick={() => setOverrideTarget(null)} className="text-xs text-slate-600 px-2">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="space-y-3.5">
        {filtered.map((emg) => (
          <div key={emg._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-500">{emg.emergencyId}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      emg.severity === 'Critical'
                        ? 'bg-red-100 text-red-700'
                        : emg.severity === 'High'
                        ? 'bg-orange-100 text-orange-700'
                        : 'bg-yellow-100 text-yellow-800'
                    }`}
                  >
                    {emg.severity} {emg.type}
                  </span>
                  {emg.isSimulated && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-700">
                      Simulation Scenario
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">{emg.title}</h3>
                <p className="text-xs text-slate-500">
                  {emg.location}, {emg.district}, {emg.state} • Affected: {(emg.affectedPopulation || 0).toLocaleString()} people
                </p>
              </div>

              <div className="text-right">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900 text-white text-xs font-bold">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                  Priority: {emg.priorityScore}/100
                </div>
                {emg.priorityOverride?.overridden && (
                  <p className="text-[10px] text-indigo-600 font-semibold mt-1">
                    Manual Override ({emg.priorityOverride.reason})
                  </p>
                )}
              </div>
            </div>

            <p className="text-xs text-slate-700">{emg.description}</p>

            {emg.priorityFactors && (
              <div className="grid grid-cols-5 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl">
                <span>Severity: <strong>{emg.priorityFactors.severity}</strong></span>
                <span>Pop: <strong>{emg.priorityFactors.population}</strong></span>
                <span>Shortage: <strong>{emg.priorityFactors.shortage}</strong></span>
                <span>Weather: <strong>{emg.priorityFactors.weatherRisk}</strong></span>
                <span>Access: <strong>{emg.priorityFactors.accessibility}</strong></span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onRunAI(emg)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  <Cpu className="w-3.5 h-3.5" /> Run Multi-Agent AI Plan
                </button>
                <button
                  onClick={() => {
                    setOverrideTarget(emg);
                    setOverrideScore(emg.priorityScore);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Override Priority
                </button>
                <button
                  onClick={() => addQuickRoadblock(emg)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                >
                  <AlertOctagon className="w-3.5 h-3.5" /> Add Roadblock
                </button>
              </div>

              <select
                value={emg.status}
                onChange={(e) => updateStatus(emg._id, e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
              >
                {['Reported', 'Under Assessment', 'Relief In Progress', 'Resolved'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
