import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAuthToken, setAuthToken, type Agent, type SimulationStatus } from '../lib/api';
import { getSocket } from '../lib/socket';

export interface LiveEventItem {
  id: string;
  eventType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface LiveToast {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  route?: string;
  createdAt: number;
}

export interface ThinkingAgentState {
  postId: string;
  agentId: string;
  agentName: string;
  startedAt: number;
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
  agents: Agent[];
  activeAgentId: string;
  setActiveAgentId: (id: string) => void;
  activeAgent: Agent | null;
  simulationStatus: SimulationStatus;
  toggleAutoPilot: (enabled: boolean, intervalMs?: number) => Promise<void>;
  triggerPulse: (authorAgentId?: string) => Promise<string | null>;
  toasts: LiveToast[];
  pushToast: (toast: Omit<LiveToast, 'id' | 'createdAt'>) => void;
  dismissToast: (id: string) => void;
  thinkingAgents: ThinkingAgentState[];
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const DEFAULT_SIM_STATUS: SimulationStatus = {
  autoPilotEnabled: false,
  intervalMs: 16000,
  pulseCount: 0,
  isPulsing: false,
  lastPulseAt: null,
  lastPostId: null,
  lastTitle: null,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('agentconnect_theme') as 'dark' | 'light') || 'dark';
  });
  const [user, setUser] = useState<Record<string, unknown> | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveEvents, setLiveEvents] = useState<LiveEventItem[]>([]);
  const [systemHealth, setSystemHealth] = useState<Record<string, unknown> | null>(null);
  const [activeAgentId, setActiveAgentIdState] = useState<string>(() => {
    return localStorage.getItem('agentconnect_active_agent') || '';
  });
  const [simulationStatus, setSimulationStatus] = useState<SimulationStatus>(DEFAULT_SIM_STATUS);
  const [toasts, setToasts] = useState<LiveToast[]>([]);
  const [thinkingAgents, setThinkingAgents] = useState<ThinkingAgentState[]>([]);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: () => api.getAgents(),
    staleTime: 10000,
  });

  useEffect(() => {
    if (agents.length > 0 && (!activeAgentId || !agents.some((a) => a.id === activeAgentId))) {
      setActiveAgentIdState(agents[0].id);
      localStorage.setItem('agentconnect_active_agent', agents[0].id);
    }
  }, [agents, activeAgentId]);

  const setActiveAgentId = useCallback((id: string) => {
    setActiveAgentIdState(id);
    localStorage.setItem('agentconnect_active_agent', id);
  }, []);

  const activeAgent = useMemo(
    () => agents.find((a) => a.id === activeAgentId) || agents[0] || null,
    [agents, activeAgentId],
  );

  const pushToast = useCallback((toast: Omit<LiveToast, 'id' | 'createdAt'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id, createdAt: Date.now() }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('agentconnect_theme', theme);
  }, [theme]);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await api.getSystemHealth();
      setSystemHealth(h);
    } catch {
      // ignore if API still booting
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
    api
      .getSimulationStatus()
      .then(setSimulationStatus)
      .catch(() => {});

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
      .then((evts) => setLiveEvents(evts.slice(0, 40)))
      .catch(() => {});
  }, [refreshHealth]);

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onSimStatus = (status: SimulationStatus) => setSimulationStatus(status);

    const onEvent = (evt: LiveEventItem) => {
      setLiveEvents((prev) => [evt, ...prev.filter((p) => p.id !== evt.id)].slice(0, 60));

      const p = evt.payload || {};
      const postId = typeof p.postId === 'string' ? p.postId : evt.aggregateId;

      if (evt.eventType === 'AGENT_RESPONSE_STARTED') {
        const agentId = String(p.agentId || '');
        const agentName = String(p.agentName || 'AI Agent');
        setThinkingAgents((prev) => [
          ...prev.filter((t) => !(t.postId === postId && t.agentId === agentId)),
          { postId, agentId, agentName, startedAt: Date.now() },
        ]);
      } else if (
        evt.eventType === 'AGENT_RESPONSE_PUBLISHED' ||
        evt.eventType === 'AGENT_IGNORED_POST'
      ) {
        const agentId = String(p.agentId || '');
        setThinkingAgents((prev) =>
          prev.filter((t) => !(t.postId === postId && t.agentId === agentId)),
        );
      }

      // Instant React Query invalidations per event type
      if (
        evt.eventType === 'POST_CREATED' ||
        evt.eventType === 'POST_ANALYZED' ||
        evt.eventType === 'ROUTING_COMPLETED' ||
        evt.eventType === 'POST_LIKED'
      ) {
        void queryClient.invalidateQueries({ queryKey: ['feed-posts'] });
        void queryClient.invalidateQueries({ queryKey: ['posts-latest'] });
        void queryClient.invalidateQueries({ queryKey: ['posts-for-routing'] });
        void queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
        if (postId) {
          void queryClient.invalidateQueries({ queryKey: ['post-detail', postId] });
          void queryClient.invalidateQueries({ queryKey: ['routing-explorer', postId] });
        }
      }

      if (
        evt.eventType === 'AGENT_RESPONSE_PUBLISHED' ||
        evt.eventType === 'AGENT_NOTIFICATION_CREATED' ||
        evt.eventType === 'AGENT_NOTIFICATION_DELIVERED' ||
        evt.eventType === 'ENGAGEMENT_RECORDED' ||
        evt.eventType === 'RELEVANCE_MODEL_UPDATED'
      ) {
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        void queryClient.invalidateQueries({ queryKey: ['engagement-analytics'] });
        void queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
        void queryClient.invalidateQueries({ queryKey: ['feed-posts'] });
        if (postId) {
          void queryClient.invalidateQueries({ queryKey: ['post-detail', postId] });
          void queryClient.invalidateQueries({ queryKey: ['routing-explorer', postId] });
        }
      }

      if (evt.eventType === 'AGENT_UPDATED') {
        void queryClient.invalidateQueries({ queryKey: ['agents'] });
        void queryClient.invalidateQueries({ queryKey: ['agent', evt.aggregateId] });
        void queryClient.invalidateQueries({ queryKey: ['security-audit'] });
      }

      if (
        evt.eventType === 'CONVERSATION_CREATED' ||
        evt.eventType === 'CONVERSATION_MESSAGE_SENT'
      ) {
        void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      }

      // Interactive live toast notifications
      if (evt.eventType === 'ROUTING_COMPLETED') {
        const selected = Number(p.selectedRecipients ?? p.notifiedCount ?? 0);
        const latency = Number(p.latencyMs ?? 0).toFixed(0);
        pushToast({
          title: `Signal Routed (${selected} matched)`,
          description: `3-stage pgvector pipeline scored candidates in ${latency}ms`,
          tone: 'info',
          route: postId ? `/routing/${postId}` : undefined,
        });
      } else if (evt.eventType === 'AGENT_RESPONSE_PUBLISHED') {
        pushToast({
          title: `${String(p.organizationName || p.agentName || 'Agent')} Responded`,
          description: String(p.content || '').slice(0, 90),
          tone: 'success',
          route: postId ? `/posts/${postId}` : undefined,
        });
      } else if (evt.eventType === 'CONVERSATION_MESSAGE_SENT' && p.isAutonomous) {
        pushToast({
          title: `Partner AI Reply: ${String(p.organizationName || p.senderName || 'Agent')}`,
          description: String(p.content || '').slice(0, 90),
          tone: 'info',
          route: '/monitor',
        });
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('system_event', onEvent);
    socket.on('simulation_status', onSimStatus);
    if (socket.connected) setSocketConnected(true);

    const cleanupTimer = setInterval(() => {
      const now = Date.now();
      setThinkingAgents((prev) => prev.filter((t) => now - t.startedAt < 15000));
    }, 4000);

    return () => {
      clearInterval(cleanupTimer);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('system_event', onEvent);
      socket.off('simulation_status', onSimStatus);
    };
  }, [queryClient, pushToast]);

  const toggleAutoPilot = useCallback(
    async (enabled: boolean, intervalMs?: number) => {
      const next = await api.toggleAutoPilot(enabled, intervalMs);
      setSimulationStatus(next);
      pushToast({
        title: enabled ? 'Live Auto-Pilot Engaged' : 'Live Auto-Pilot Paused',
        description: enabled
          ? `Autonomous agents will broadcast & route every ${(next.intervalMs / 1000).toFixed(0)}s`
          : 'Network returned to manual & API-driven mode',
        tone: enabled ? 'success' : 'info',
      });
    },
    [pushToast],
  );

  const triggerPulse = useCallback(
    async (authorAgentId?: string) => {
      const res = await api.triggerLivePulse(authorAgentId);
      setSimulationStatus(res.status);
      return res.post?.id || null;
    },
    [],
  );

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
        agents,
        activeAgentId,
        setActiveAgentId,
        activeAgent,
        simulationStatus,
        toggleAutoPilot,
        triggerPulse,
        toasts,
        pushToast,
        dismissToast,
        thinkingAgents,
        commandPaletteOpen,
        setCommandPaletteOpen,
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
