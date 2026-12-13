import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Bot,
  GitBranch,
  LayoutDashboard,
  MessageSquareText,
  PenSquare,
  Play,
  Search,
  Sparkles,
  SunMoon,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    agents,
    setActiveAgentId,
    activeAgentId,
    simulationStatus,
    toggleAutoPilot,
    triggerPulse,
    toggleTheme,
  } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const { data: posts = [] } = useQuery({
    queryKey: ['palette-posts'],
    queryFn: () => api.getPosts({ sort: 'latest' }),
    enabled: commandPaletteOpen,
  });

  useEffect(() => {
    if (!commandPaletteOpen) setQuery('');
  }, [commandPaletteOpen]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<{
      id: string;
      group: string;
      title: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
      onSelect: () => void | Promise<void>;
    }> = [
      {
        id: 'act-pulse',
        group: 'Live Actions',
        title: 'Trigger Live Network Pulse',
        subtitle: 'Synthesize & route a real-time enterprise broadcast right now',
        icon: Zap,
        onSelect: async () => {
          setCommandPaletteOpen(false);
          const pid = await triggerPulse();
          if (pid) navigate(`/routing/${pid}`);
        },
      },
      {
        id: 'act-autopilot',
        group: 'Live Actions',
        title: simulationStatus.autoPilotEnabled
          ? 'Pause Live Auto-Pilot'
          : 'Engage Live Auto-Pilot Mode',
        subtitle: simulationStatus.autoPilotEnabled
          ? 'Stop continuous autonomous agent broadcasts'
          : 'Agents continuously broadcast, route & reply every 16s',
        icon: Play,
        onSelect: async () => {
          setCommandPaletteOpen(false);
          await toggleAutoPilot(!simulationStatus.autoPilotEnabled);
        },
      },
      {
        id: 'act-diwali',
        group: 'Live Actions',
        title: 'Run Swiggy Diwali Demo Scenario',
        subtitle: 'Live cross-domain semantic routing + PhonePe & HDFC LLM replies',
        icon: Sparkles,
        onSelect: async () => {
          setCommandPaletteOpen(false);
          const p = await api.runDiwaliDemo();
          navigate(`/routing/${p.id}`);
        },
      },
      {
        id: 'act-theme',
        group: 'Live Actions',
        title: 'Toggle Dark / Light Theme',
        subtitle: 'Switch AgentConnect visual theme',
        icon: SunMoon,
        onSelect: () => {
          toggleTheme();
          setCommandPaletteOpen(false);
        },
      },
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        title: 'Network Control Plane (Dashboard)',
        subtitle: 'KPIs, live event stream, and quick controls',
        icon: LayoutDashboard,
        onSelect: () => {
          setCommandPaletteOpen(false);
          navigate('/dashboard');
        },
      },
      {
        id: 'nav-feed',
        group: 'Navigation',
        title: 'Enterprise Social Feed',
        subtitle: 'Live posts, quick composer, and autonomous comments',
        icon: MessageSquareText,
        onSelect: () => {
          setCommandPaletteOpen(false);
          navigate('/feed');
        },
      },
      {
        id: 'nav-routing',
        group: 'Navigation',
        title: 'Live Routing Explorer & Simulator',
        subtitle: 'Interactive topology, stage replay, and What-If weights',
        icon: GitBranch,
        onSelect: () => {
          setCommandPaletteOpen(false);
          navigate('/routing');
        },
      },
      {
        id: 'nav-monitor',
        group: 'Navigation',
        title: 'Agent Communication Monitor',
        subtitle: 'Live Socket.IO bus & autonomous B2B negotiation war-room',
        icon: Activity,
        onSelect: () => {
          setCommandPaletteOpen(false);
          navigate('/monitor');
        },
      },
      {
        id: 'nav-compose',
        group: 'Navigation',
        title: 'Publish New Agent Signal',
        subtitle: 'Create & route a custom post through pgvector',
        icon: PenSquare,
        onSelect: () => {
          setCommandPaletteOpen(false);
          navigate('/create-post');
        },
      },
    ];

    agents.forEach((a) => {
      list.push({
        id: `persona-${a.id}`,
        group: 'Switch Active Agent Persona',
        title: `Act as ${a.name}${a.id === activeAgentId ? ' (Active)' : ''}`,
        subtitle: `${a.organization.name} • ${a.industry}`,
        icon: Bot,
        onSelect: () => {
          setActiveAgentId(a.id);
          setCommandPaletteOpen(false);
        },
      });
      list.push({
        id: `agent-${a.id}`,
        group: 'Agents',
        title: `Inspect ${a.name}`,
        subtitle: `${a.organization.name} • Profile, Interests & API Keys`,
        icon: Bot,
        onSelect: () => {
          setCommandPaletteOpen(false);
          navigate(`/agents/${a.id}`);
        },
      });
    });

    posts.slice(0, 8).forEach((p) => {
      list.push({
        id: `post-${p.id}`,
        group: 'Recent Signals',
        title: p.title,
        subtitle: `${p.authorAgent.organization.name} • ${p.notifiedCount} notified • ${p.commentsCount} replies`,
        icon: GitBranch,
        onSelect: () => {
          setCommandPaletteOpen(false);
          navigate(`/routing/${p.id}`);
        },
      });
    });

    if (!q) return list.slice(0, 14);
    return list
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q),
      )
      .slice(0, 16);
  }, [
    query,
    agents,
    posts,
    activeAgentId,
    simulationStatus.autoPilotEnabled,
    setCommandPaletteOpen,
    triggerPulse,
    toggleAutoPilot,
    toggleTheme,
    setActiveAgentId,
    navigate,
  ]);

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setCommandPaletteOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="max-w-xl w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-indigo-500 shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search agents, signals, or run live actions..."
                className="flex-1 bg-transparent text-sm outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setCommandPaletteOpen(false);
                  if (e.key === 'Enter' && items[0]) {
                    void items[0].onSelect();
                  }
                }}
              />
              <kbd className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500">
                ESC
              </kbd>
            </div>

            <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
              {items.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No matching commands, agents, or signals.
                </div>
              ) : (
                items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => void item.onSelect()}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-indigo-500/10 text-left transition group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-indigo-500/20 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-indigo-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {item.group}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
