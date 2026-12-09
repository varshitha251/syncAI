import { useState } from 'react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Route as RouteIcon,
  AlertTriangle,
  Play,
  RotateCcw,
  Save,
  Send,
  Bot,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import api from '../../services/api';
import EmergencyMap from '../../components/EmergencyMap';

const CHART_COLORS = ['#10b981', '#0284c7', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6'];

export function SuppliersSection({ suppliers }) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Registered Relief Suppliers ({suppliers.length})</h2>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {suppliers.map((s) => (
          <div key={s._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
            <h3 className="font-bold text-slate-900 text-sm">{s.organizationName || s.name}</h3>
            <p className="text-xs text-indigo-600 font-semibold">{s.warehouseName}</p>
            <p className="text-xs text-slate-500">{s.warehouseAddress}</p>
            <div className="pt-2 border-t border-slate-100 flex justify-between text-xs">
              <span>Items: <strong>{s.itemCount}</strong></span>
              <span>Available Stock: <strong className="text-emerald-700">{s.totalAvailableUnits}</strong></span>
            </div>
            <p className="text-[11px] text-slate-400">Contact: {s.phone || s.email}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function InventoryManagementSection({ inventory }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="p-4 border-b border-slate-200">
        <h2 className="font-bold text-slate-900 text-base">Global Relief Inventory ({inventory.length} SKUs)</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600 uppercase">
            <tr>
              <th className="p-3">SKU</th>
              <th className="p-3">Product</th>
              <th className="p-3">Category</th>
              <th className="p-3">Supplier</th>
              <th className="p-3">Available</th>
              <th className="p-3">Reserved</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {inventory.map((i) => (
              <tr key={i._id}>
                <td className="p-3 font-semibold text-slate-500">{i.supplyId}</td>
                <td className="p-3 font-bold text-slate-900">{i.productName}</td>
                <td className="p-3">{i.category}</td>
                <td className="p-3">{i.supplierId?.organizationName || i.supplierId?.name}</td>
                <td className="p-3 font-bold">{i.availableQuantity} {i.unit}</td>
                <td className="p-3 text-cyan-700 font-semibold">{i.reservedQuantity} {i.unit}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      i.availabilityStatus === 'Available'
                        ? 'bg-emerald-100 text-emerald-700'
                        : i.availabilityStatus === 'Low Stock'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {i.availabilityStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function VehicleManagementSection({ vehicles }) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Fleet & Vehicle Management ({vehicles.length})</h2>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {vehicles.map((v) => (
          <div key={v._id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-sm">{v.vehicleNumber}</span>
              <span
                className={`px-2 py-0.5 rounded-full font-bold ${
                  v.status === 'Available'
                    ? 'bg-emerald-100 text-emerald-700'
                    : v.status === 'In Transit'
                    ? 'bg-purple-100 text-purple-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {v.status}
              </span>
            </div>
            <p className="text-slate-600">{v.vehicleType} • Max Capacity: {v.maxCapacityKg} kg</p>
            <p className="text-slate-600">Driver: <strong>{v.driverId?.name || 'Unassigned'}</strong></p>
            <p className="text-slate-500">
              GPS: {v.latitude.toFixed(4)}, {v.longitude.toFixed(4)}{' '}
              <span className="text-amber-700 font-semibold">
                ({v.isSimulatedLocation ? 'Simulated GPS' : 'Live GPS'})
              </span>
            </p>
            {v.breakdownNote && <p className="text-red-600 font-semibold">Issue: {v.breakdownNote}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function RouteOptimisationSection({ suppliers, emergencies }) {
  const [supId, setSupId] = useState(suppliers[0]?._id || '');
  const [emgId, setEmgId] = useState(emergencies[0]?._id || '');
  const [vehicleType, setVehicleType] = useState('Mini Truck');
  const [useSimGraph, setUseSimGraph] = useState(true);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const runOptimize = async () => {
    const sup = suppliers.find((s) => s._id === supId) || suppliers[0];
    const emg = emergencies.find((e) => e._id === emgId) || emergencies[0];
    if (!sup || !emg) return;
    setLoading(true);
    try {
      const res = await api.post('/dashboard/routes/optimize', {
        originLat: sup.warehouseLat,
        originLng: sup.warehouseLng,
        destLat: emg.latitude,
        destLng: emg.longitude,
        emergencyId: emg._id,
        vehicleType,
        useSimulationGraph: useSimGraph,
      });
      setResult(res.data);
    } finally {
      setLoading(false);
    }
  };

  const previewOrders = result?.recommendedRoute
    ? [
        {
          _id: 'preview',
          orderId: 'ROUTE-PREVIEW',
          status: 'Approved',
          recommendedRoute: result.recommendedRoute,
          alternativeRoutes: result.alternativeRoutes || [],
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <RouteIcon className="w-5 h-5 text-emerald-600" /> Intelligent Route Optimisation & Dijkstra Simulation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Calculates hazard-avoiding corridors using OpenRouteService or the weighted Dijkstra road graph. Routes are advisory only and never guaranteed safe.
          </p>
        </div>

        <div className="grid sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold mb-1">Origin Warehouse</label>
            <select value={supId} onChange={(e) => setSupId(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300">
              {suppliers.map((s) => (
                <option key={s._id} value={s._id}>{s.warehouseName || s.organizationName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Target Emergency</label>
            <select value={emgId} onChange={(e) => setEmgId(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300">
              {emergencies.map((e) => (
                <option key={e._id} value={e._id}>{e.emergencyId} — {e.location}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Vehicle Class</label>
            <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300">
              {['Bike', 'Car', 'Van', 'Mini Truck', 'Truck'].map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>
          <button
            onClick={runOptimize}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
          >
            {loading ? 'Optimizing...' : 'Compute Optimal Route'}
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input type="checkbox" checked={useSimGraph} onChange={(e) => setUseSimGraph(e.target.checked)} />
          Include Dijkstra Simulation Network Graph Analysis
        </label>
      </div>

      {result && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
            <h3 className="font-bold text-slate-900 text-sm">Route Scoring Results</h3>
            {result.manualAssessmentRequired ? (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{result.message}</span>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <p className="font-bold text-emerald-950">{result.recommendedRoute.routeName}</p>
                <p className="text-emerald-800">
                  Distance: <strong>{result.recommendedRoute.distanceKm} km</strong> | ETA:{' '}
                  <strong>{result.recommendedRoute.estimatedTimeMin} min</strong> | Score:{' '}
                  <strong>{result.recommendedRoute.score}/100</strong>
                </p>
                <p className="text-emerald-700">{result.recommendedRoute.explanation}</p>
              </div>
            )}

            {result.rejectedRoutes?.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-bold text-red-700">Rejected Unsafe Corridors:</p>
                {result.rejectedRoutes.map((r, i) => (
                  <p key={i} className="p-2 rounded-lg bg-red-50 text-red-800">{r.explanation}</p>
                ))}
              </div>
            )}
          </div>

          <EmergencyMap
            emergencies={emergencies.filter((e) => e._id === emgId)}
            suppliers={suppliers.filter((s) => s._id === supId)}
            orders={previewOrders}
            showControls={false}
            height="340px"
          />
        </div>
      )}
    </div>
  );
}

export function ReliefOrdersSection({ orders, vehicles, onRefresh }) {
  const assignDriver = async (orderId, vehicleId) => {
    const veh = vehicles.find((v) => v._id === vehicleId);
    if (!veh) return;
    await api.post(`/orders/${orderId}/status`, {
      status: 'Driver Assigned',
      vehicleId: veh._id,
      driverId: veh.driverId?._id || veh.driverId,
      note: `Coordinator assigned ${veh.vehicleNumber}`,
    });
    onRefresh();
  };

  const approve = async (id) => {
    await api.post(`/orders/${id}/approve`, { notes: 'Coordinator approved relief order' });
    onRefresh();
  };

  const cancel = async (id) => {
    await api.post(`/orders/${id}/status`, { status: 'Cancelled', note: 'Cancelled by coordinator' });
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Relief Orders Lifecycle ({orders.length})</h2>
      <div className="space-y-3">
        {orders.map((o) => (
          <div key={o._id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-indigo-600">{o.orderId}</span>
                <h3 className="font-bold text-slate-900 text-sm">{o.emergencyId?.title}</h3>
                <p className="text-slate-500">
                  From: {o.supplierId?.organizationName} → To: {o.deliveryDestination?.address}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 font-bold text-slate-800">{o.status}</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {o.supplyItems.map((it, idx) => (
                <span key={idx} className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200">
                  {it.productName}: <strong>{it.allocatedQty}</strong> {it.unit}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {['AI Proposed', 'Pending Approval'].includes(o.status) && (
                <button onClick={() => approve(o._id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Reserve Stock
                </button>
              )}
              {!['Delivered', 'Cancelled', 'Rejected'].includes(o.status) && (
                <>
                  <select
                    defaultValue=""
                    onChange={(e) => e.target.value && assignDriver(o._id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  >
                    <option value="">Reassign Vehicle...</option>
                    {vehicles.filter((v) => v.availability).map((v) => (
                      <option key={v._id} value={v._id}>
                        {v.vehicleNumber} ({v.vehicleType})
                      </option>
                    ))}
                  </select>
                  <button onClick={() => cancel(o._id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 font-semibold">
                    <XCircle className="w-3.5 h-3.5" /> Cancel & Release Stock
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DeliveryTrackingSection({ orders, vehicles, emergencies }) {
  const activeOrders = orders.filter((o) => !['Rejected', 'Cancelled', 'Delivered'].includes(o.status));
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-slate-900">Real-Time Delivery Tracking (Socket.IO)</h2>
      <EmergencyMap emergencies={emergencies} vehicles={vehicles} orders={activeOrders} height="420px" />
      <div className="grid md:grid-cols-2 gap-4">
        {activeOrders.map((o) => (
          <div key={o._id} className="bg-white rounded-2xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="font-bold text-indigo-600">{o.orderId}</span>
              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold">{o.status}</span>
            </div>
            <p><strong>Driver:</strong> {o.driverId?.name || 'Unassigned'} | <strong>Vehicle:</strong> {o.vehicleId?.vehicleNumber || 'Pending'}</p>
            <p><strong>Pickup:</strong> {o.pickupLocation?.address}</p>
            <p><strong>Destination:</strong> {o.deliveryDestination?.address}</p>
            <p><strong>ETA:</strong> ~{o.estimatedTravelTimeMin} min</p>
            {o.vehicleId && (
              <p className="text-amber-700 font-semibold">
                Telemetry: ({o.vehicleId.latitude?.toFixed(4)}, {o.vehicleId.longitude?.toFixed(4)}) —{' '}
                {o.vehicleId.isSimulatedLocation ? 'Simulated GPS' : 'Live GPS'}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsReportsSection({ overview, emergencies }) {
  const supplyDist = overview?.supplyDistribution || [];
  const orderBreakdown = overview?.orderStatusBreakdown || [];

  const sevCounts = ['Critical', 'High', 'Medium', 'Low'].map((s) => ({
    name: s,
    value: emergencies.filter((e) => e.severity === s).length,
  }));

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-slate-900">Analytics & Operational Reports</h2>
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 h-80 flex flex-col">
          <h3 className="text-sm font-bold mb-3">Inventory Available vs Reserved by Category</h3>
          <div className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={supplyDist}>
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="available" fill="#10b981" />
                <Bar dataKey="reserved" fill="#0284c7" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 h-80 flex flex-col">
          <h3 className="text-sm font-bold mb-3">Emergencies by Severity</h3>
          <div className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={sevCounts} dataKey="value" nameKey="name" outerRadius={90} label>
                  {sevCounts.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold mb-2">Relief Order Status Summary</h3>
        <div className="flex flex-wrap gap-3">
          {orderBreakdown.map((b) => (
            <div key={b.status} className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-500">{b.status}:</span> <strong className="text-slate-900">{b.count}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SimulationModeSection({ onRefresh, onRunScenarioAI }) {
  const [loading, setLoading] = useState('');

  const loadScenario = async (scenario) => {
    setLoading(scenario);
    try {
      const res = await api.post('/dashboard/simulation/load', { scenario });
      await onRefresh();
      if (res.data.emergency && onRunScenarioAI) {
        onRunScenarioAI(res.data.emergency);
      }
    } finally {
      setLoading('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Academic Emergency Simulation Mode</h2>
        <p className="text-xs text-slate-500">
          Launch predefined disaster scenarios with hazard polygons, blocked roads, and simulated GPS to demonstrate the full LangGraph multi-agent pipeline.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold">Scenario 01</span>
          <h3 className="text-lg font-bold text-slate-900">Flood Emergency in Hyderabad</h3>
          <p className="text-xs text-slate-600">
            Simulates Musi Basin inundation in Amberpet & Begum Bazar (24,000 affected), flooded low-lying polygons, and causeway roadblocks.
          </p>
          <button
            onClick={() => loadScenario('hyderabad-flood')}
            disabled={Boolean(loading)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            <Play className="w-4 h-4" /> {loading === 'hyderabad-flood' ? 'Loading...' : 'Load & Launch AI Analysis'}
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">Scenario 02</span>
          <h3 className="text-lg font-bold text-slate-900">Cyclone Emergency in Coastal Andhra Pradesh</h3>
          <p className="text-xs text-slate-600">
            Simulates Category-3 cyclone landfall near Kakinada Port (31,000 affected) with storm surge exclusion zones and shelter tent demand.
          </p>
          <button
            onClick={() => loadScenario('coastal-cyclone')}
            disabled={Boolean(loading)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            <Play className="w-4 h-4" /> {loading === 'coastal-cyclone' ? 'Loading...' : 'Load & Launch AI Analysis'}
          </button>
        </div>
      </div>

      <div className="bg-slate-100 rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
        <p className="text-xs text-slate-700">Reset the entire workspace back to the clean academic baseline seed dataset.</p>
        <button
          onClick={() => loadScenario('reset-all')}
          disabled={Boolean(loading)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Baseline Dataset
        </button>
      </div>
    </div>
  );
}

export function SettingsSection({ settings, apiStatus, onRefresh }) {
  const [weights, setWeights] = useState(
    settings?.priorityWeights || { severity: 30, population: 25, shortage: 20, weatherRisk: 15, accessibility: 10 }
  );
  const [refreshMin, setRefreshMin] = useState(settings?.weatherRefreshMinutes || 5);
  const [saved, setSaved] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    await api.put('/dashboard/settings', {
      priorityWeights: weights,
      weatherRefreshMinutes: Number(refreshMin),
    });
    setSaved(true);
    onRefresh();
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-2xl space-y-5">
      <h2 className="text-xl font-bold text-slate-900">Platform Configuration & API Status</h2>
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2 text-xs">
        <p className="font-bold text-slate-900">External Integrations</p>
        <p>OpenWeatherMap API: <strong>{apiStatus?.openWeatherConfigured ? 'Live Key Active' : 'Simulated Fallback Active'}</strong></p>
        <p>OpenRouteService API: <strong>{apiStatus?.openRouteServiceConfigured ? 'Live Key Active' : 'Dijkstra / Corridor Fallback Active'}</strong></p>
      </div>

      <form onSubmit={save} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">AI Priority Scoring Weights (%)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          {Object.entries(weights).map(([k, val]) => (
            <div key={k}>
              <label className="block font-semibold capitalize mb-1">{k}</label>
              <input
                type="number"
                value={val}
                onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
          ))}
          <div>
            <label className="block font-semibold mb-1">Weather Refresh (min)</label>
            <input
              type="number"
              min="1"
              max="60"
              value={refreshMin}
              onChange={(e) => setRefreshMin(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
        </div>
        {saved && <p className="text-xs text-emerald-700 font-semibold">Settings saved.</p>}
        <button type="submit" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
          <Save className="w-4 h-4" /> Save Configuration
        </button>
      </form>
    </div>
  );
}

export function CoordinatorAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'bot',
      text: 'Ask me about live emergencies, available vehicles, drinking water stock, pending orders, or shortages.',
    },
  ]);
  const [loading, setLoading] = useState(false);

  const ask = async (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    const userQ = q.trim();
    setQ('');
    setMessages((m) => [...m, { role: 'user', text: userQ }]);
    setLoading(true);
    try {
      const res = await api.post('/ai/chat', { question: userQ });
      setMessages((m) => [...m, { role: 'bot', text: res.data.answer, source: res.data.source }]);
    } catch {
      setMessages((m) => [...m, { role: 'bot', text: 'AI Assistant could not reach backend.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 left-5 z-50">
      {open ? (
        <div className="w-80 sm:w-96 bg-white rounded-2xl border border-slate-300 shadow-2xl overflow-hidden flex flex-col max-h-[460px]">
          <div className="bg-slate-950 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Bot className="w-4 h-4 text-emerald-400" /> Emergency AI Assistant (Read-Only)
            </div>
            <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-white text-xs">✕</button>
          </div>
          <div className="p-3 flex-1 overflow-y-auto space-y-2.5 text-xs bg-slate-50">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl ${
                  m.role === 'user' ? 'bg-indigo-600 text-white ml-8' : 'bg-white border border-slate-200 mr-6 text-slate-800'
                }`}
              >
                <p className="whitespace-pre-line">{m.text}</p>
                {m.source && <p className="text-[10px] opacity-60 mt-1">{m.source}</p>}
              </div>
            ))}
            {loading && <p className="text-slate-400 italic">Querying verified database...</p>}
          </div>
          <form onSubmit={ask} className="p-2.5 border-t border-slate-200 bg-white flex gap-2">
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Which emergency has highest priority?"
              className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300"
            />
            <button type="submit" className="p-2 rounded-xl bg-slate-900 text-white">
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-950 text-white text-xs font-bold shadow-xl border border-slate-700 hover:bg-slate-800"
        >
          <Bot className="w-4 h-4 text-emerald-400" /> AI Assistant
        </button>
      )}
    </div>
  );
}
