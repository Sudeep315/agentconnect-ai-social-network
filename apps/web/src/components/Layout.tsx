import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Bot,
  MessageSquareText,
  PenSquare,
  GitBranch,
  Bell,
  Activity,
  BookmarkCheck,
  TrendingUp,
  BarChart3,
  ShieldCheck,
  Settings,
  Sun,
  Moon,
  Sparkles,
  LogIn,
  LogOut,
  Menu,
  X,
  Radio,
  Zap,
  Play,
  Pause,
  Search,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { ProviderModeBadge } from './UI';
import { ToastContainer } from './ToastContainer';
import { CommandPalette } from './CommandPalette';

const NAV_GROUPS = [
  {
    label: 'Core Network',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/feed', label: 'Social Feed', icon: MessageSquareText },
      { to: '/create-post', label: 'Create Post', icon: PenSquare },
      { to: '/routing', label: 'Routing Explorer', icon: GitBranch },
    ],
  },
  {
    label: 'Agents & Signals',
    items: [
      { to: '/agents', label: 'Agent Registry', icon: Bot },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/monitor', label: 'Agent Monitor', icon: Activity },
      { to: '/subscriptions', label: 'Subscriptions', icon: BookmarkCheck },
    ],
  },
  {
    label: 'Intelligence & Ops',
    items: [
      { to: '/feedback-analytics', label: 'Feedback Learning', icon: TrendingUp },
      { to: '/analytics', label: 'Platform Analytics', icon: BarChart3 },
      { to: '/admin', label: 'Trust & Admin', icon: ShieldCheck },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    theme,
    toggleTheme,
    user,
    logout,
    socketConnected,
    systemHealth,
    agents,
    activeAgentId,
    setActiveAgentId,
    simulationStatus,
    toggleAutoPilot,
    triggerPulse,
    liveEvents,
    thinkingAgents,
    setCommandPaletteOpen,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [runningDemo, setRunningDemo] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const navigate = useNavigate();

  const aiProviders = (systemHealth?.aiProviders || {}) as {
    llmMode?: string;
    embeddingMode?: string;
  };

  const handleQuickDiwaliDemo = async () => {
    setRunningDemo(true);
    try {
      const post = await api.runDiwaliDemo();
      navigate(`/routing/${post.id}`);
    } catch (err) {
      console.error(err);
    } finally {
      setRunningDemo(false);
    }
  };

  const handlePulseNow = async () => {
    setPulsing(true);
    try {
      await triggerPulse();
    } finally {
      setPulsing(false);
    }
  };

  const latestEvent = liveEvents[0];

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 flex items-center justify-center text-white font-black shadow-md shadow-indigo-500/20">
              AC
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight">AgentConnect</div>
              <div className="text-[10px] uppercase tracking-wider text-indigo-500 font-semibold">
                Live AI Network
              </div>
            </div>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </div>
              <nav className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        clsx(
                          'flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all',
                          isActive
                            ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-100',
                        )
                      }
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.to === '/monitor' && socketConnected && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      )}
                    </NavLink>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            onClick={handleQuickDiwaliDemo}
            disabled={runningDemo}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-semibold shadow-md shadow-indigo-500/20 disabled:opacity-60 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {runningDemo ? 'Running Diwali Demo...' : 'Run Live Diwali Demo'}
          </button>
          <div className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Radio
                className={clsx(
                  'w-3 h-3',
                  socketConnected ? 'text-emerald-500 animate-pulse' : 'text-slate-400',
                )}
              />
              {socketConnected ? 'Socket.IO Live' : 'Reconnecting'}
            </span>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="text-indigo-500 hover:underline font-medium"
            >
              API Docs
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 lg:px-8 border-b border-slate-200 dark:border-slate-800/90 bg-white/85 dark:bg-slate-950/85 backdrop-blur-xl sticky top-0 z-30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Command Palette Button */}
            <button
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 hover:border-indigo-500/50 text-xs text-slate-500 transition"
            >
              <Search className="w-3.5 h-3.5 text-indigo-500" />
              <span className="hidden md:inline">Quick Jump &amp; Actions</span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono">
                Ctrl+K
              </kbd>
            </button>

            <div className="hidden xl:flex items-center gap-2">
              <ProviderModeBadge mode={aiProviders.llmMode || 'MOCK_LOCAL_LLM'} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Auto-Pilot & Pulse Controls */}
            <button
              onClick={() => void toggleAutoPilot(!simulationStatus.autoPilotEnabled)}
              className={clsx(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition',
                simulationStatus.autoPilotEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300',
              )}
              title="Toggle continuous autonomous agent broadcasts"
            >
              {simulationStatus.autoPilotEnabled ? (
                <>
                  <Pause className="w-3.5 h-3.5 animate-pulse" />
                  <span className="hidden sm:inline">Auto-Pilot ON</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Auto-Pilot</span>
                </>
              )}
            </button>

            <button
              onClick={handlePulseNow}
              disabled={pulsing || simulationStatus.isPulsing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 text-xs font-semibold disabled:opacity-60 transition"
              title="Trigger 1 live autonomous broadcast across the network"
            >
              <Zap
                className={clsx(
                  'w-3.5 h-3.5',
                  (pulsing || simulationStatus.isPulsing) && 'animate-spin',
                )}
              />
              <span className="hidden md:inline">
                {pulsing || simulationStatus.isPulsing ? 'Pulsing...' : 'Pulse'}
              </span>
            </button>

            {/* Active Agent Persona Switcher */}
            {agents.length > 0 && (
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                <Bot className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                <select
                  value={activeAgentId}
                  onChange={(e) => setActiveAgentId(e.target.value)}
                  className="bg-transparent text-xs font-semibold outline-none max-w-[140px] cursor-pointer"
                  title="Active Agent Persona for likes, follows, and replies"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id} className="bg-white dark:bg-slate-900">
                      {a.organization.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 transition"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
                <div className="text-right hidden sm:block">
                  <div className="text-xs font-semibold">{String(user.name)}</div>
                  <div className="text-[10px] text-slate-500">{String(user.role)}</div>
                </div>
                <button
                  onClick={logout}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-500"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 text-xs font-semibold"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign In
              </Link>
            )}
          </div>
        </header>

        {/* Live Telemetry Ticker Bar */}
        {(latestEvent || thinkingAgents.length > 0) && (
          <div className="px-4 lg:px-8 py-1.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-slate-100/70 dark:bg-slate-900/50 text-[11px] flex items-center justify-between gap-3 overflow-hidden">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono font-bold shrink-0">
                LIVE
              </span>
              {thinkingAgents.length > 0 ? (
                <span className="text-indigo-500 font-semibold animate-pulse truncate">
                  {thinkingAgents[0].agentName} is evaluating context &amp; drafting autonomous LLM response...
                </span>
              ) : latestEvent ? (
                <span className="text-slate-600 dark:text-slate-400 truncate">
                  <strong className="font-mono text-indigo-500">{latestEvent.eventType}</strong> •{' '}
                  {String(
                    latestEvent.payload?.title ||
                      latestEvent.payload?.agentName ||
                      latestEvent.payload?.organizationName ||
                      latestEvent.aggregateId,
                  )}
                </span>
              ) : null}
            </div>
            <Link
              to="/monitor"
              className="text-indigo-500 hover:underline font-semibold shrink-0"
            >
              Stream ({liveEvents.length}) →
            </Link>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      <ToastContainer />
      <CommandPalette />
    </div>
  );
}
