import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ShieldAlert,
  Map,
  CloudRain,
  Cpu,
  Warehouse,
  Boxes,
  Truck,
  Route,
  ClipboardList,
  Navigation,
  Bell,
  BarChart3,
  PlayCircle,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import EmergencyMap from '../components/EmergencyMap';
import NotificationsPanel from '../components/NotificationsPanel';
import AdminOverviewSection from './admin/AdminOverviewSection';
import EmergencyManagementSection from './admin/EmergencyManagementSection';
import WeatherMonitoringSection from './admin/WeatherMonitoringSection';
import AIAgentControlCenter from './admin/AIAgentControlCenter';
import {
  SuppliersSection,
  InventoryManagementSection,
  VehicleManagementSection,
  RouteOptimisationSection,
  ReliefOrdersSection,
  DeliveryTrackingSection,
  AnalyticsReportsSection,
  SimulationModeSection,
  SettingsSection,
  CoordinatorAssistantWidget,
} from './admin/LogisticsSections';

const SIDEBAR_ITEMS = [
  { key: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { key: 'emergencies', label: 'Emergency Management', icon: ShieldAlert },
  { key: 'map', label: 'Emergency Map', icon: Map },
  { key: 'weather', label: 'Weather Monitoring', icon: CloudRain },
  { key: 'agents', label: 'AI Agent Control Center', icon: Cpu },
  { key: 'suppliers', label: 'Suppliers', icon: Warehouse },
  { key: 'inventory', label: 'Inventory Management', icon: Boxes },
  { key: 'vehicles', label: 'Vehicle Management', icon: Truck },
  { key: 'routes', label: 'Route Optimisation', icon: Route },
  { key: 'orders', label: 'Relief Orders', icon: ClipboardList },
  { key: 'tracking', label: 'Delivery Tracking', icon: Navigation },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'analytics', label: 'Analytics and Reports', icon: BarChart3 },
  { key: 'simulation', label: 'Simulation Mode', icon: PlayCircle },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const { socket, addToast } = useSocket();
  const [tab, setTab] = useState('overview');
  const [mobileMenu, setMobileMenu] = useState(false);

  const [overview, setOverview] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [orders, setOrders] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [settingsData, setSettingsData] = useState({ settings: null, apiStatus: null });
  const [selectedEmergencyId, setSelectedEmergencyId] = useState('');
  const [runningAI, setRunningAI] = useState(false);

  // Admin Hazard Zone Drawer State
  const [drawingHazard, setDrawingHazard] = useState(false);
  const [draftPolygon, setDraftPolygon] = useState([]);
  const [hazardTargetId, setHazardTargetId] = useState('');

  const loadAll = async () => {
    try {
      const [ov, em, su, inv, veh, ord, wf, st] = await Promise.all([
        api.get('/dashboard/overview'),
        api.get('/emergencies'),
        api.get('/inventory/suppliers'),
        api.get('/inventory'),
        api.get('/vehicles?all=true'),
        api.get('/orders'),
        api.get('/ai/workflows'),
        api.get('/dashboard/settings'),
      ]);
      setOverview(ov.data);
      const emgList = em.data.emergencies || [];
      setEmergencies(emgList);
      if (!selectedEmergencyId && emgList[0]) setSelectedEmergencyId(emgList[0]._id);
      if (!hazardTargetId && emgList[0]) setHazardTargetId(emgList[0]._id);
      setSuppliers(su.data.suppliers || []);
      setInventory(inv.data.items || []);
      setVehicles(veh.data.vehicles || []);
      setOrders(ord.data.orders || []);
      setWorkflows(wf.data.workflows || []);
      setSettingsData(st.data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const events = [
      'emergency:updated',
      'inventory:updated',
      'vehicle:location',
      'vehicle:updated',
      'order:updated',
      'route:replanned',
      'agent:workflow_completed',
      'agent:workflow_failed',
    ];
    events.forEach((ev) => socket.on(ev, loadAll));
    return () => events.forEach((ev) => socket.off(ev, loadAll));
  }, [socket]);

  const runAIWorkflow = async (emergencyId) => {
    if (!emergencyId) return;
    setSelectedEmergencyId(emergencyId);
    setTab('agents');
    setRunningAI(true);
    try {
      await api.post(`/ai/run/${emergencyId}`);
      addToast('LangGraph Workflow Complete', 'Multi-agent plan generated and awaiting approval.', 'success');
      await loadAll();
    } catch (err) {
      addToast('AI Workflow Error', err.response?.data?.message || 'Ensure Python AI service is running.', 'critical');
      await loadAll();
    } finally {
      setRunningAI(false);
    }
  };

  const saveDraftHazardPolygon = async () => {
    if (!hazardTargetId || draftPolygon.length < 3) return;
    const name = window.prompt('Enter Hazard Zone Name:', 'Coordinator Marked Hazard Zone');
    if (!name) return;
    await api.post(`/emergencies/${hazardTargetId}/hazard-zone`, {
      name,
      severity: 'High',
      coordinates: draftPolygon,
    });
    setDraftPolygon([]);
    setDrawingHazard(false);
    loadAll();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-200 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenu ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="overflow-y-auto flex-1">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <p className="font-bold text-white text-base">RescueSync AI</p>
              <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest">
                Emergency Command
              </p>
            </div>
            <button onClick={() => setMobileMenu(false)} className="lg:hidden text-slate-400">
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav className="p-2.5 space-y-0.5">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    setTab(item.key);
                    setMobileMenu(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                    tab === item.key
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-slate-800">
          <p className="px-2 text-xs font-semibold text-white truncate">{user?.name}</p>
          <p className="px-2 text-[10px] text-slate-400 mb-2 truncate">{user?.organizationName}</p>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="lg:hidden p-1.5 rounded-lg border border-slate-200">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-slate-900 text-base sm:text-lg">
              {SIDEBAR_ITEMS.find((i) => i.key === tab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setTab('agents')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold"
            >
              <Cpu className="w-3.5 h-3.5" /> AI Status: {overview?.stats?.aiWorkflowStatus || 'Idle'}
            </button>
            <button onClick={() => setTab('notifications')} className="p-2 rounded-xl hover:bg-slate-100">
              <NotificationsPanel compact />
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 flex-1 max-w-7xl w-full mx-auto pb-20">
          {tab === 'overview' && (
            <AdminOverviewSection
              overview={overview}
              emergencies={emergencies}
              suppliers={suppliers}
              vehicles={vehicles}
              orders={orders}
              onNavigate={setTab}
            />
          )}

          {tab === 'emergencies' && (
            <EmergencyManagementSection
              emergencies={emergencies}
              onRefresh={loadAll}
              onRunAI={(emg) => runAIWorkflow(emg._id)}
            />
          )}

          {tab === 'map' && (
            <div className="space-y-4">
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">Admin Hazard Zone Tool:</span>
                  <select
                    value={hazardTargetId}
                    onChange={(e) => setHazardTargetId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300"
                  >
                    {emergencies.map((e) => (
                      <option key={e._id} value={e._id}>{e.emergencyId} — {e.location}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    onClick={() => {
                      setDrawingHazard(!drawingHazard);
                      setDraftPolygon([]);
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold ${
                      drawingHazard ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-white'
                    }`}
                  >
                    {drawingHazard ? 'Cancel Drawing' : '+ Draw Hazard Polygon'}
                  </button>
                  {drawingHazard && draftPolygon.length >= 3 && (
                    <button
                      onClick={saveDraftHazardPolygon}
                      className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold"
                    >
                      Save Polygon ({draftPolygon.length} pts)
                    </button>
                  )}
                </div>
              </div>
              <EmergencyMap
                emergencies={emergencies}
                suppliers={suppliers}
                vehicles={vehicles}
                orders={orders}
                height="560px"
                drawingHazard={drawingHazard}
                draftPolygon={draftPolygon}
                onAddPolygonPoint={(pt) => setDraftPolygon((prev) => [...prev, pt])}
              />
            </div>
          )}

          {tab === 'weather' && <WeatherMonitoringSection emergencies={emergencies} />}

          {tab === 'agents' && (
            <AIAgentControlCenter
              emergencies={emergencies}
              workflows={workflows}
              selectedEmergencyId={selectedEmergencyId}
              setSelectedEmergencyId={setSelectedEmergencyId}
              onRunWorkflow={runAIWorkflow}
              runningAI={runningAI}
              onRefreshAll={loadAll}
            />
          )}

          {tab === 'suppliers' && <SuppliersSection suppliers={suppliers} />}
          {tab === 'inventory' && <InventoryManagementSection inventory={inventory} />}
          {tab === 'vehicles' && <VehicleManagementSection vehicles={vehicles} />}
          {tab === 'routes' && <RouteOptimisationSection suppliers={suppliers} emergencies={emergencies} />}
          {tab === 'orders' && <ReliefOrdersSection orders={orders} vehicles={vehicles} onRefresh={loadAll} />}
          {tab === 'tracking' && (
            <DeliveryTrackingSection orders={orders} vehicles={vehicles} emergencies={emergencies} />
          )}
          {tab === 'notifications' && <NotificationsPanel />}
          {tab === 'analytics' && <AnalyticsReportsSection overview={overview} emergencies={emergencies} />}
          {tab === 'simulation' && (
            <SimulationModeSection
              onRefresh={loadAll}
              onRunScenarioAI={(emg) => runAIWorkflow(emg._id)}
            />
          )}
          {tab === 'settings' && (
            <SettingsSection
              settings={settingsData.settings}
              apiStatus={settingsData.apiStatus}
              onRefresh={loadAll}
            />
          )}
        </main>
      </div>

      <CoordinatorAssistantWidget />
    </div>
  );
}
