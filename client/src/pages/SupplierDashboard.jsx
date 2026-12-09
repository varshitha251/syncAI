import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Boxes,
  PlusCircle,
  Inbox,
  CheckSquare,
  CheckCircle2,
  AlertTriangle,
  Bell,
  User,
  LogOut,
  Package,
  Menu,
  X,
} from 'lucide-react';
import api, { SERVER_BASE } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import NotificationsPanel from '../components/NotificationsPanel';
import ProfileView from '../components/ProfileView';

const CATEGORIES = [
  'Drinking water',
  'Food packets',
  'Rice and grains',
  'Medicines',
  'First aid kits',
  'Blankets',
  'Clothes',
  'Tents',
  'Hygiene products',
  'Emergency equipment',
  'Other essential supplies',
];

const NAV_ITEMS = [
  { key: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { key: 'inventory', label: 'My Inventory', icon: Boxes },
  { key: 'add', label: 'Add Supplies', icon: PlusCircle },
  { key: 'incoming', label: 'Incoming Relief Orders', icon: Inbox },
  { key: 'accepted', label: 'Accepted Orders', icon: CheckSquare },
  { key: 'completed', label: 'Completed Orders', icon: CheckCircle2 },
  { key: 'alerts', label: 'Stock Alerts', icon: AlertTriangle },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'profile', label: 'Profile', icon: User },
];

export default function SupplierDashboard() {
  const { user, logout } = useAuth();
  const { socket } = useSocket();
  const [tab, setTab] = useState('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [inventory, setInventory] = useState([]);
  const [orders, setOrders] = useState([]);
  const [msg, setMsg] = useState('');

  const [newSupply, setNewSupply] = useState({
    productName: '',
    category: 'Drinking water',
    availableQuantity: 100,
    unit: 'units',
    minThreshold: 50,
    warehouseLocation: user?.warehouseAddress || '',
    latitude: user?.warehouseLat || 17.4312,
    longitude: user?.warehouseLng || 78.5541,
    expiryDate: '',
  });
  const [imageFile, setImageFile] = useState(null);

  const loadData = async () => {
    try {
      const [invRes, ordRes] = await Promise.all([api.get('/inventory?mine=true'), api.get('/orders')]);
      setInventory(invRes.data.items || []);
      setOrders(ordRes.data.orders || []);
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
    socket.on('inventory:updated', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('inventory:updated', refresh);
    };
  }, [socket]);

  const handleAddSupply = async (e) => {
    e.preventDefault();
    setMsg('');
    if (newSupply.availableQuantity < 0) {
      setMsg('Quantity cannot be negative.');
      return;
    }
    try {
      const fd = new FormData();
      Object.entries(newSupply).forEach(([k, v]) => {
        if (v !== '' && v !== null) fd.append(k, v);
      });
      if (imageFile) fd.append('image', imageFile);
      await api.post('/inventory', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setMsg('Supply item added to warehouse inventory.');
      setNewSupply({ ...newSupply, productName: '', availableQuantity: 100 });
      setImageFile(null);
      await loadData();
      setTab('inventory');
    } catch (err) {
      setMsg(err.response?.data?.message || 'Failed to add supply item.');
    }
  };

  const handleStockUpdate = async (id, nextQty) => {
    const qty = Number(nextQty);
    if (Number.isNaN(qty) || qty < 0) return;
    await api.put(`/inventory/${id}`, { availableQuantity: qty });
    loadData();
  };

  const handleOrderAction = async (orderId, status, note = '') => {
    await api.post(`/orders/${orderId}/status`, { status, note });
    loadData();
  };

  const incomingOrders = orders.filter((o) => o.status === 'Approved');
  const acceptedOrders = orders.filter((o) =>
    ['Supplier Accepted', 'Ready for Pickup', 'Driver Assigned', 'Picked Up', 'In Transit'].includes(o.status)
  );
  const completedOrders = orders.filter((o) => o.status === 'Delivered');
  const lowStockItems = inventory.filter((i) => i.availabilityStatus !== 'Available');
  const totalAvailable = inventory.reduce((s, i) => s + i.availableQuantity, 0);
  const totalReserved = inventory.reduce((s, i) => s + i.reservedQuantity, 0);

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
              <p className="text-[11px] text-cyan-400 font-semibold uppercase tracking-wider">Supplier Portal</p>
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
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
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
            <p className="font-semibold text-white truncate">{user?.organizationName || user?.name}</p>
            <p className="text-slate-400 truncate text-[11px]">{user?.warehouseName || 'Supplier Depot'}</p>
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

        <main className="p-4 sm:p-6 flex-1 space-y-6 max-w-6xl w-full mx-auto">
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Available Stock Units', value: totalAvailable.toLocaleString(), tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                  { label: 'Reserved Stock Units', value: totalReserved.toLocaleString(), tone: 'text-cyan-700 bg-cyan-50 border-cyan-200' },
                  { label: 'Incoming Relief Orders', value: incomingOrders.length, tone: 'text-amber-700 bg-amber-50 border-amber-200' },
                  { label: 'Low / Out of Stock Alerts', value: lowStockItems.length, tone: 'text-red-700 bg-red-50 border-red-200' },
                ].map((c) => (
                  <div key={c.label} className={`p-4 rounded-2xl border ${c.tone}`}>
                    <p className="text-xs font-semibold opacity-80">{c.label}</p>
                    <p className="text-2xl font-extrabold mt-1">{c.value}</p>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="font-bold text-slate-900 text-sm mb-3">Warehouse Profile</h3>
                <p className="text-xs text-slate-600">
                  <strong>Organization:</strong> {user?.organizationName || user?.name} |{' '}
                  <strong>Depot:</strong> {user?.warehouseName} ({user?.warehouseAddress})
                </p>
              </div>
            </div>
          )}

          {tab === 'inventory' && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-bold text-slate-900 text-sm">Warehouse Inventory ({inventory.length} items)</h2>
                <button
                  onClick={() => setTab('add')}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                >
                  + Add Supply
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-3">Item</th>
                      <th className="p-3">Category</th>
                      <th className="p-3">Available</th>
                      <th className="p-3">Reserved</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Adjust Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inventory.map((item) => (
                      <tr key={item._id}>
                        <td className="p-3">
                          <div className="flex items-center gap-2.5">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl.startsWith('http') ? item.imageUrl : `${SERVER_BASE}${item.imageUrl}`}
                                alt={item.productName}
                                className="w-9 h-9 rounded-lg object-cover border"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                                <Package className="w-4 h-4" />
                              </div>
                            )}
                            <div>
                              <p className="font-bold text-slate-900">{item.productName}</p>
                              <p className="text-[11px] text-slate-500">{item.supplyId}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">{item.category}</td>
                        <td className="p-3 font-semibold">{item.availableQuantity} {item.unit}</td>
                        <td className="p-3 text-cyan-700 font-semibold">{item.reservedQuantity} {item.unit}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              item.availabilityStatus === 'Available'
                                ? 'bg-emerald-100 text-emerald-700'
                                : item.availabilityStatus === 'Low Stock'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {item.availabilityStatus}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleStockUpdate(item._id, Math.max(0, item.availableQuantity - 50))}
                              className="px-2 py-1 rounded border border-slate-300 hover:bg-slate-100"
                            >
                              -50
                            </button>
                            <button
                              onClick={() => handleStockUpdate(item._id, item.availableQuantity + 50)}
                              className="px-2 py-1 rounded border border-slate-300 hover:bg-slate-100"
                            >
                              +50
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'add' && (
            <form onSubmit={handleAddSupply} className="bg-white rounded-2xl border border-slate-200 p-6 max-w-2xl space-y-4">
              <h2 className="font-bold text-slate-900 text-base">Add Essential Relief Supplies</h2>
              {msg && <p className="text-xs p-2.5 rounded-lg bg-emerald-50 text-emerald-800">{msg}</p>}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={newSupply.productName}
                    onChange={(e) => setNewSupply({ ...newSupply, productName: e.target.value })}
                    placeholder="e.g. Drinking Water Cans (20L)"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select
                    value={newSupply.category}
                    onChange={(e) => setNewSupply({ ...newSupply, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Available Quantity</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newSupply.availableQuantity}
                    onChange={(e) => setNewSupply({ ...newSupply, availableQuantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Unit</label>
                  <input
                    type="text"
                    required
                    value={newSupply.unit}
                    onChange={(e) => setNewSupply({ ...newSupply, unit: e.target.value })}
                    placeholder="cans, packets, kits, kg"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Low-Stock Alert Threshold</label>
                  <input
                    type="number"
                    min="0"
                    value={newSupply.minThreshold}
                    onChange={(e) => setNewSupply({ ...newSupply, minThreshold: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={newSupply.expiryDate}
                    onChange={(e) => setNewSupply({ ...newSupply, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Optional Supply Image (PNG/JPG)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600"
                />
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
                Save to Inventory
              </button>
            </form>
          )}

          {(tab === 'incoming' || tab === 'accepted' || tab === 'completed') && (
            <div className="space-y-4">
              {(tab === 'incoming' ? incomingOrders : tab === 'accepted' ? acceptedOrders : completedOrders).length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  No orders in this category.
                </div>
              ) : (
                (tab === 'incoming' ? incomingOrders : tab === 'accepted' ? acceptedOrders : completedOrders).map((o) => (
                  <div key={o._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-indigo-600">{o.orderId}</span>
                        <h3 className="font-bold text-slate-900 text-sm">
                          {o.emergencyId?.title || 'Emergency Relief Dispatch'}
                        </h3>
                        <p className="text-xs text-slate-500">Destination: {o.deliveryDestination?.address}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
                        {o.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {o.supplyItems.map((it, idx) => (
                        <span key={idx} className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                          {it.productName}: <strong>{it.allocatedQty}</strong> {it.unit}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {o.status === 'Approved' && (
                        <>
                          <button
                            onClick={() => handleOrderAction(o._id, 'Supplier Accepted', 'Confirmed stock availability')}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                          >
                            Accept Order
                          </button>
                          <button
                            onClick={() => handleOrderAction(o._id, 'Rejected', 'Unable to fulfill at this moment')}
                            className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
                          >
                            Reject Order
                          </button>
                        </>
                      )}
                      {o.status === 'Supplier Accepted' && (
                        <button
                          onClick={() => handleOrderAction(o._id, 'Ready for Pickup', 'Supplies packed at loading bay')}
                          className="px-3.5 py-2 rounded-xl bg-cyan-600 text-white text-xs font-semibold"
                        >
                          Mark Ready for Pickup
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'alerts' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-bold text-slate-900 text-sm">Low & Out-of-Stock Alerts</h2>
              {lowStockItems.length === 0 ? (
                <p className="text-xs text-emerald-700">All inventory items are above minimum threshold levels.</p>
              ) : (
                lowStockItems.map((i) => (
                  <div key={i._id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-amber-950">{i.productName}</p>
                      <p className="text-xs text-amber-800">
                        Available: {i.availableQuantity} {i.unit} (Min threshold: {i.minThreshold})
                      </p>
                    </div>
                    <button
                      onClick={() => handleStockUpdate(i._id, i.availableQuantity + 200)}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                    >
                      Restock +200
                    </button>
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
