import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Truck,
  MapPin,
  Route,
  Navigation,
  ClipboardCheck,
  History,
  Bell,
  User,
  LogOut,
  AlertOctagon,
  RefreshCw,
  Menu,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import EmergencyMap from '../components/EmergencyMap';
import NotificationsPanel from '../components/NotificationsPanel';
import ProfileView from '../components/ProfileView';

const NAV_ITEMS = [
  { key: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { key: 'assigned', label: 'Assigned Deliveries', icon: Truck },
  { key: 'pickup', label: 'Pickup Details', icon: MapPin },
  { key: 'route', label: 'Recommended Route', icon: Route },
  { key: 'gps', label: 'Live Location Sharing', icon: Navigation },
  { key: 'status', label: 'Delivery Status', icon: ClipboardCheck },
  { key: 'history', label: 'Delivery History', icon: History },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'profile', label: 'Profile', icon: User },
];

export default function DriverDashboard() {
  const { user, logout } = useAuth();
  const { socket, addToast } = useSocket();
  const [tab, setTab] = useState('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [vehicles, setVehicles] = useState([]);
  const [orders, setOrders] = useState([]);
  const [simStepIdx, setSimStepIdx] = useState(0);

  const [newVehicle, setNewVehicle] = useState({
    vehicleNumber: '',
    vehicleType: 'Van',
    maxCapacityKg: 1200,
  });

  const [roadblockForm, setRoadblockForm] = useState({
    roadName: '',
    reason: 'Floodwater blockage',
  });

  const loadData = async () => {
    try {
      const [vRes, oRes] = await Promise.all([api.get('/vehicles'), api.get('/orders')]);
      setVehicles(vRes.data.vehicles || []);
      setOrders(oRes.data.orders || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadData();
    socket.on('order:updated', refresh);
    socket.on('route:replanned', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('route:replanned', refresh);
    };
  }, [socket]);

  const activeVehicle = vehicles[0] || null;
  const activeOrders = orders.filter((o) => !['Delivered', 'Rejected', 'Cancelled'].includes(o.status));
  const completedOrders = orders.filter((o) => o.status === 'Delivered');
  const currentOrder = activeOrders[0] || null;

  const registerVehicle = async (e) => {
    e.preventDefault();
    await api.post('/vehicles', newVehicle);
    setNewVehicle({ vehicleNumber: '', vehicleType: 'Van', maxCapacityKg: 1200 });
    loadData();
  };

  const updateVehicleStatus = async (status, breakdownNote = '') => {
    if (!activeVehicle) return;
    await api.put(`/vehicles/${activeVehicle._id}`, { status, breakdownNote });
    loadData();
  };

  const shareBrowserGps = () => {
    if (!activeVehicle || !navigator.geolocation) {
      addToast('GPS Unavailable', 'Browser geolocation unavailable. Use Simulated GPS Mode below.', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await api.put(`/vehicles/${activeVehicle._id}/location`, {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          isSimulatedLocation: false,
        });
        addToast('Live GPS Shared', 'Coordinates updated from browser geolocation.', 'success');
        loadData();
      },
      () => {
        addToast('Permission Denied', 'Location permission denied. Use Simulated GPS Step instead.', 'warning');
      }
    );
  };

  const stepSimulatedGps = async () => {
    if (!activeVehicle) return;
    const waypoints = currentOrder?.recommendedRoute?.waypoints;
    let nextLat = activeVehicle.latitude + 0.004;
    let nextLng = activeVehicle.longitude + 0.004;
    if (waypoints && waypoints.length > 0) {
      const idx = (simStepIdx + 1) % waypoints.length;
      setSimStepIdx(idx);
      nextLat = waypoints[idx][0];
      nextLng = waypoints[idx][1];
    }
    await api.put(`/vehicles/${activeVehicle._id}/location`, {
      latitude: nextLat,
      longitude: nextLng,
      isSimulatedLocation: true,
    });
    addToast('Simulated GPS Moved', `Vehicle moved to (${nextLat.toFixed(4)}, ${nextLng.toFixed(4)}).`, 'info');
    loadData();
  };

  const updateDeliveryStatus = async (orderId, status) => {
    await api.post(`/orders/${orderId}/status`, {
      status,
      note: `Driver updated status to ${status}`,
    });
    loadData();
  };

  const requestAltRoute = async (orderId) => {
    try {
      await api.post(`/orders/${orderId}/recalculate-route`);
      addToast('Route Recalculated', 'Updated route recommendation loaded.', 'success');
      loadData();
    } catch (err) {
      addToast('Manual Assessment Needed', err.response?.data?.message || 'No valid route found.', 'critical');
    }
  };

  const reportRoadblock = async (e) => {
    e.preventDefault();
    if (!currentOrder?.emergencyId?._id) return;
    const lat = activeVehicle?.latitude || currentOrder.deliveryDestination?.latitude;
    const lng = activeVehicle?.longitude || currentOrder.deliveryDestination?.longitude;
    await api.post(`/emergencies/${currentOrder.emergencyId._id}/roadblock`, {
      roadName: roadblockForm.roadName,
      reason: roadblockForm.reason,
      latitude: lat,
      longitude: lng,
    });
    setRoadblockForm({ roadName: '', reason: 'Floodwater blockage' });
    addToast('Roadblock Reported', 'Route Optimisation Agent recalculated active routes.', 'warning');
    loadData();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-200 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenu ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <p className="font-bold text-white text-base">RescueSync AI</p>
              <p className="text-[11px] text-purple-400 font-semibold uppercase tracking-wider">Driver Mobile Desk</p>
            </div>
            <button onClick={() => setMobileMenu(false)} className="lg:hidden text-slate-400">
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    setTab(item.key);
                    setMobileMenu(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                    tab === item.key
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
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
          <div className="px-3 py-2 mb-2 text-xs">
            <p className="font-semibold text-white truncate">{user?.name}</p>
            <p className="text-slate-400 text-[11px]">
              {activeVehicle ? `${activeVehicle.vehicleNumber} (${activeVehicle.status})` : 'No Vehicle Registered'}
            </p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="lg:hidden p-1.5 rounded-lg border border-slate-200">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-slate-900 text-base sm:text-lg">
              {NAV_ITEMS.find((n) => n.key === tab)?.label}
            </h1>
          </div>
          <button onClick={() => setTab('notifications')} className="p-2 rounded-xl hover:bg-slate-100">
            <NotificationsPanel compact />
          </button>
        </header>

        <main className="p-4 sm:p-6 flex-1 space-y-5 max-w-5xl w-full mx-auto">
          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200">
                  <p className="text-xs font-semibold text-purple-700">Assigned Deliveries</p>
                  <p className="text-2xl font-extrabold text-purple-950 mt-1">{activeOrders.length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-xs font-semibold text-emerald-700">Completed Deliveries</p>
                  <p className="text-2xl font-extrabold text-emerald-950 mt-1">{completedOrders.length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-slate-200">
                  <p className="text-xs font-semibold text-slate-500">Vehicle Status</p>
                  <p className="text-base font-bold text-slate-900 mt-1">{activeVehicle?.status || 'Unregistered'}</p>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-slate-200">
                  <p className="text-xs font-semibold text-slate-500">Telemetry Mode</p>
                  <p className="text-sm font-bold text-amber-700 mt-1">
                    {activeVehicle?.isSimulatedLocation ? 'Simulated GPS' : 'Live GPS'}
                  </p>
                </div>
              </div>

              {!activeVehicle ? (
                <form onSubmit={registerVehicle} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3 max-w-md">
                  <h3 className="font-bold text-sm text-slate-900">Register Your Delivery Vehicle</h3>
                  <input
                    type="text"
                    required
                    placeholder="Vehicle Number (e.g. TS-09-AB-1234)"
                    value={newVehicle.vehicleNumber}
                    onChange={(e) => setNewVehicle({ ...newVehicle, vehicleNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                  <select
                    value={newVehicle.vehicleType}
                    onChange={(e) => setNewVehicle({ ...newVehicle, vehicleType: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  >
                    {['Bike', 'Car', 'Van', 'Mini Truck', 'Truck'].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    placeholder="Max Capacity (kg)"
                    value={newVehicle.maxCapacityKg}
                    onChange={(e) => setNewVehicle({ ...newVehicle, maxCapacityKg: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
                    Register Vehicle
                  </button>
                </form>
              ) : (
                <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {activeVehicle.vehicleNumber} — {activeVehicle.vehicleType} ({activeVehicle.maxCapacityKg} kg)
                    </p>
                    <p className="text-xs text-slate-500">
                      Position: {activeVehicle.latitude.toFixed(4)}, {activeVehicle.longitude.toFixed(4)} (
                      {activeVehicle.isSimulatedLocation ? 'Simulated Location' : 'Live GPS'})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => updateVehicleStatus('Available')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Set Available
                    </button>
                    <button
                      onClick={() => updateVehicleStatus('Under Maintenance', 'Driver reported mechanical issue')}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                    >
                      Report Breakdown
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {(tab === 'assigned' || tab === 'pickup' || tab === 'status') && (
            <div className="space-y-4">
              {activeOrders.length === 0 ? (
                <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
                  No active deliveries assigned yet.
                </div>
              ) : (
                activeOrders.map((o) => (
                  <div key={o._id} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-purple-700">{o.orderId}</span>
                        <h3 className="font-bold text-slate-900 text-sm">{o.emergencyId?.title}</h3>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800">
                        {o.status}
                      </span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl">
                      <div>
                        <p className="font-bold text-slate-700">Pickup Warehouse</p>
                        <p className="text-slate-600">{o.pickupLocation?.address}</p>
                        <p className="text-slate-500">Supplier: {o.supplierId?.organizationName || o.supplierId?.name}</p>
                      </div>
                      <div>
                        <p className="font-bold text-slate-700">Emergency Destination</p>
                        <p className="text-slate-600">{o.deliveryDestination?.address}</p>
                        <p className="text-slate-500">ETA: ~{o.estimatedTravelTimeMin} min</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {['Approved', 'Supplier Accepted', 'Ready for Pickup', 'Driver Assigned'].includes(o.status) && (
                        <button
                          onClick={() => updateDeliveryStatus(o._id, 'Picked Up')}
                          className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                        >
                          Mark Picked Up
                        </button>
                      )}
                      {o.status === 'Picked Up' && (
                        <button
                          onClick={() => updateDeliveryStatus(o._id, 'In Transit')}
                          className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
                        >
                          Start Transit
                        </button>
                      )}
                      {o.status === 'In Transit' && (
                        <button
                          onClick={() => updateDeliveryStatus(o._id, 'Delivered')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                        >
                          Confirm Successful Delivery
                        </button>
                      )}
                      <button
                        onClick={() => requestAltRoute(o._id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Request Alternative Route
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {(tab === 'route' || tab === 'gps') && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Location & Route Controls</h3>
                  <p className="text-xs text-slate-500">
                    Share real browser GPS or advance simulated vehicle GPS along the recommended relief route.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={shareBrowserGps}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                  >
                    Share Live Browser GPS
                  </button>
                  <button
                    onClick={stepSimulatedGps}
                    className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
                  >
                    Step Simulated GPS
                  </button>
                </div>
              </div>

              {currentOrder && (
                <form onSubmit={reportRoadblock} className="bg-white p-4 rounded-2xl border border-red-200 flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-xs font-bold text-red-900 mb-1">
                      <AlertOctagon className="w-3.5 h-3.5 inline mr-1" /> Report Roadblock (Triggers AI Route Replanning)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Road or bridge name..."
                      value={roadblockForm.roadName}
                      onChange={(e) => setRoadblockForm({ ...roadblockForm, roadName: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Reason"
                    value={roadblockForm.reason}
                    onChange={(e) => setRoadblockForm({ ...roadblockForm, reason: e.target.value })}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-300"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold">
                    Report Blockage
                  </button>
                </form>
              )}

              <EmergencyMap
                emergencies={currentOrder?.emergencyId ? [currentOrder.emergencyId] : []}
                vehicles={vehicles}
                orders={activeOrders}
                showControls={false}
                height="400px"
              />
            </div>
          )}

          {tab === 'history' && (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {completedOrders.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No completed deliveries yet.</div>
              ) : (
                completedOrders.map((o) => (
                  <div key={o._id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{o.orderId} — {o.deliveryDestination?.address}</p>
                      <p className="text-slate-500">Allocated {o.totalAllocatedQty} units</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                      Delivered
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'notifications' && <NotificationsPanel />}
          {tab === 'profile' && <ProfileView />}
        </main>
      </div>
    </div>
  );
}
