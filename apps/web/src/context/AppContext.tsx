import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getAuthToken, setAuthToken } from '../lib/api';
import { getSocket } from '../lib/socket';

export interface LiveEventItem {
  id: string;
  eventType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface AppContextValue {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  user: Record<string, unknown> | null;
  setUser: (u: Record<string, unknown> | null) => void;
  logout: () => void;
  socketConnected: boolean;
  liveEvents: LiveEventItem[];
  systemHealth: Record<string, unknown> | null;
  refreshHealth: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('agentconnect_theme') as 'dark' | 'light') || 'dark';
  });
  const [user, setUser] = useState<Record<string, unknown> | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveEvents, setLiveEvents] = useState<LiveEventItem[]>([]);
  const [systemHealth, setSystemHealth] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('agentconnect_theme', theme);
  }, [theme]);

  const refreshHealth = async () => {
    try {
      const h = await api.getSystemHealth();
      setSystemHealth(h);
    } catch {
      // ignore if API still booting
    }
  };

  useEffect(() => {
    refreshHealth();
    if (getAuthToken()) {
      api
        .me()
        .then((res) => {
          if (res.user) setUser(res.user);
        })
        .catch(() => setAuthToken(null));
    }
    api
      .getEvents()
      .then((evts) => setLiveEvents(evts.slice(0, 30)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onEvent = (evt: LiveEventItem) => {
      setLiveEvents((prev) => [evt, ...prev.filter((p) => p.id !== evt.id)].slice(0, 50));
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('system_event', onEvent);
    if (socket.connected) setSocketConnected(true);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('system_event', onEvent);
    };
  }, []);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  const logout = () => {
    setAuthToken(null);
    setUser(null);
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        user,
        setUser,
        logout,
        socketConnected,
        liveEvents,
        systemHealth,
        refreshHealth,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
