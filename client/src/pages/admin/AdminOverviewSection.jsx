import {
  AlertTriangle,
  Flame,
  Warehouse,
  Truck,
  ClipboardList,
  CheckCircle2,
  Boxes,
  Users,
  Cpu,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import EmergencyMap from '../../components/EmergencyMap';

export default function AdminOverviewSection({
  overview,
  emergencies,
  suppliers,
  vehicles,
  orders,
  onNavigate,
}) {
  const stats = overview?.stats || {};
  const supplyDist = overview?.supplyDistribution || [];
  const alerts = overview?.recentAlerts || [];
  const activity = overview?.recentActivity || [];

  const kpis = [
    { label: 'Active Emergencies', value: stats.totalActiveEmergencies ?? 0, icon: AlertTriangle, color: 'text-orange-600 bg-orange-50' },
    { label: 'Critical Emergencies', value: stats.criticalEmergencies ?? 0, icon: Flame, color: 'text-red-600 bg-red-50' },
    { label: 'Registered Suppliers', value: stats.registeredSuppliers ?? 0, icon: Warehouse, color: 'text-blue-600 bg-blue-50' },
    { label: 'Available Vehicles', value: `${stats.availableVehicles ?? 0} / ${stats.totalVehicles ?? 0}`, icon: Truck, color: 'text-purple-600 bg-purple-50' },
    { label: 'Pending Relief Orders', value: stats.pendingOrders ?? 0, icon: ClipboardList, color: 'text-amber-600 bg-amber-50' },
    { label: 'Completed Deliveries', value: stats.completedDeliveries ?? 0, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Available Supplies', value: (stats.totalAvailableSupplies ?? 0).toLocaleString(), icon: Boxes, color: 'text-cyan-600 bg-cyan-50' },
    { label: 'Affected Population', value: (stats.affectedPopulation ?? 0).toLocaleString(), icon: Users, color: 'text-rose-600 bg-rose-50' },
    { label: 'AI Agent Workflow', value: stats.aiWorkflowStatus || 'Idle', icon: Cpu, color: 'text-indigo-600 bg-indigo-50' },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{k.label}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${k.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-xl font-extrabold text-slate-900 mt-2">{k.value}</p>
            </div>
          );
        })}
      </div>

      {/* Map + Supply Chart */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-bold text-slate-900">Live Operations Map</h3>
            <button
              onClick={() => onNavigate('map')}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Expand Full Map →
            </button>
          </div>
          <EmergencyMap
            emergencies={emergencies}
            suppliers={suppliers}
            vehicles={vehicles}
            orders={orders}
            height="360px"
            showControls={false}
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Supply Distribution (DB Live)</h3>
          <div className="flex-1 min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={supplyDist.slice(0, 6)} layout="vertical" margin={{ left: 10, right: 15 }}>
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="category" width={95} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="available" name="Available" fill="#10b981" radius={[0, 4, 4, 0]} />
                <Bar dataKey="reserved" name="Reserved" fill="#0284c7" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Alerts + Activity Logs */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Emergency & System Alerts</h3>
            <button onClick={() => onNavigate('notifications')} className="text-xs font-semibold text-indigo-600">
              View All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {alerts.slice(0, 5).map((a) => (
              <div key={a._id} className="py-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">{a.title}</span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(a.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{a.message}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Recent Activity Audit Log</h3>
          <div className="divide-y divide-slate-100">
            {activity.slice(0, 6).map((act) => (
              <div key={act._id} className="py-2 text-xs flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {act.action} <span className="text-slate-400 font-normal">({act.entityId})</span>
                  </p>
                  <p className="text-slate-600">{act.details}</p>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {new Date(act.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
