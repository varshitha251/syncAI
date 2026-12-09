import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [toasts, setToasts] = useState([]);

  const addToast = (title, message, severity = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [{ id, title, message, severity }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  };

  useEffect(() => {
    if (!user) {
      if (socket) socket.disconnect();
      setSocket(null);
      return;
    }

    const token = localStorage.getItem('rescuesync_token');
    const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
    const s = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('notification:new', (notif) => {
      addToast(notif.title, notif.message, notif.severity || 'info');
    });

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [user?._id]);

  return (
    <SocketContext.Provider value={{ socket, toasts, addToast, dismissToast: (id) => setToasts((p) => p.filter((t) => t.id !== id)) }}>
      {children}
      {/* Real-time Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border p-3.5 shadow-lg backdrop-blur bg-white/95 transition-all ${
              t.severity === 'critical'
                ? 'border-red-300 text-red-950'
                : t.severity === 'warning'
                ? 'border-amber-300 text-amber-950'
                : t.severity === 'success'
                ? 'border-emerald-300 text-emerald-950'
                : 'border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide">{t.title}</p>
                <p className="text-xs opacity-85 mt-0.5">{t.message}</p>
              </div>
              <button
                onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
                className="text-xs font-semibold opacity-60 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
