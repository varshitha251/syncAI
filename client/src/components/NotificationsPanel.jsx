import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';

export default function NotificationsPanel({ compact = false }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { socket } = useSocket();

  const load = async () => {
    try {
      const res = await api.get('/dashboard/notifications');
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handler = () => load();
    socket.on('notification:new', handler);
    return () => socket.off('notification:new', handler);
  }, [socket]);

  const markRead = async (id) => {
    await api.put(`/dashboard/notifications/${id}/read`);
    load();
  };

  const markAllRead = async () => {
    await api.put('/dashboard/notifications/read-all');
    load();
  };

  if (compact) {
    return (
      <div className="relative flex items-center gap-2">
        <Bell className="w-5 h-5 text-slate-600" />
        {unreadCount > 0 && (
          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-red-600 text-white">
            {unreadCount}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Notifications & Alert Feed</h2>
          <p className="text-sm text-slate-500">
            Real-time operational alerts across emergencies, weather, stock, and fleet logistics.
          </p>
        </div>
        <button
          onClick={markAllRead}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <CheckCheck className="w-4 h-4" /> Mark All Read ({unreadCount})
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No notifications recorded yet.</div>
        ) : (
          notifications.map((n) => (
            <div
              key={n._id}
              className={`p-4 flex items-start justify-between gap-4 ${
                n.isRead ? 'bg-white' : 'bg-indigo-50/40'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      n.severity === 'critical'
                        ? 'bg-red-100 text-red-700'
                        : n.severity === 'warning'
                        ? 'bg-amber-100 text-amber-800'
                        : n.severity === 'success'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {n.type}
                  </span>
                  {!n.isRead && (
                    <span className="w-2 h-2 rounded-full bg-indigo-600 inline-block" title="Unread" />
                  )}
                  <span className="text-xs text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600">{n.message}</p>
              </div>
              {!n.isRead && (
                <button
                  onClick={() => markRead(n._id)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
