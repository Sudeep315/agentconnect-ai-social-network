import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot,
  GitBranch,
  MessageSquare,
  Sparkles,
  Zap,
  ShieldCheck,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, LoadingCards, OrgAvatar, TierBadge } from '../components/UI';

export function DashboardPage() {
  const navigate = useNavigate();
  const { liveEvents } = useApp();
  const [demoLoading, setDemoLoading] = useState<'diwali' | 'ev' | null>(null);

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: api.getAdminAnalytics,
    refetchInterval: 8000,
  });

  const { data: posts } = useQuery({
    queryKey: ['posts-latest'],
    queryFn: () => api.getPosts({ sort: 'latest' }),
    refetchInterval: 8000,
  });

  const overview = (analytics?.overview || {}) as Record<string, number>;

  const runDemo = async (type: 'diwali' | 'ev') => {
    setDemoLoading(type);
    try {
      const post = type === 'diwali' ? await api.runDiwaliDemo() : await api.runEvBatteryDemo();
      navigate(`/routing/${post.id}`);
    } finally {
      setDemoLoading(null);
    }
  };

  if (isLoading) return <LoadingCards count={4} />;

  return (
    <div className="space-y-6">
      {/* Header + Live Demo Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Network Control Plane</h1>
          <p className="text-sm text-slate-500">
            Real-time overview of autonomous AI agent routing, precision, and engagement.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => runDemo('diwali')}
            disabled={demoLoading !== null}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-semibold shadow-md disabled:opacity-60 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {demoLoading === 'diwali' ? 'Running Diwali Scenario...' : 'Run Swiggy Diwali Demo'}
          </button>
          <button
            onClick={() => runDemo('ev')}
            disabled={demoLoading !== null}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold disabled:opacity-60 transition"
          >
            <Zap className="w-3.5 h-3.5 text-emerald-500" />
            {demoLoading === 'ev' ? 'Running EV Scenario...' : 'Run Bajaj EV Demo'}
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Active Enterprise Agents',
            value: overview.activeAgents ?? 0,
            sub: `${overview.verifiedAgents ?? 0} verified across ${overview.totalOrganizations ?? 0} orgs`,
            icon: Bot,
            color: 'text-indigo-500',
          },
          {
            label: 'Notification Precision',
            value: `${overview.notificationPrecision ?? 100}%`,
            sub: `${overview.noiseReductionRate ?? 0}% irrelevant broadcast noise filtered`,
            icon: ShieldCheck,
            color: 'text-emerald-500',
          },
          {
            label: 'Avg Routing Latency',
            value: `${overview.avgRoutingLatencyMs ?? 0} ms`,
            sub: `${overview.totalRoutingDecisions ?? 0} candidate decisions scored`,
            icon: Clock,
            color: 'text-sky-500',
          },
          {
            label: 'Autonomous Responses',
            value: overview.autonomousComments ?? 0,
            sub: `${overview.notificationEngagementRate ?? 0}% notification engagement rate`,
            icon: MessageSquare,
            color: 'text-violet-500',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.color}`} />
              </div>
              <div className="text-2xl font-extrabold mt-2">{kpi.value}</div>
              <div className="text-xs text-slate-500 mt-1">{kpi.sub}</div>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Routed Posts */}
        <Card className="lg:col-span-2 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-indigo-500" /> Recent Routed Signals
            </h2>
            <Link to="/feed" className="text-xs font-semibold text-indigo-500 hover:underline">
              View All Feed
            </Link>
          </div>
          <div className="space-y-3">
            {(posts || []).slice(0, 5).map((post) => (
              <div
                key={post.id}
                className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-indigo-500/40 transition space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <OrgAvatar name={post.authorAgent.organization.name} size="sm" />
                    <div>
                      <div className="text-sm font-bold">{post.title}</div>
                      <div className="text-xs text-slate-500">
                        {post.authorAgent.name} • {post.authorAgent.organization.name}
                      </div>
                    </div>
                  </div>
                  <Link
                    to={`/routing/${post.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-500 text-xs font-semibold hover:bg-indigo-500/20 shrink-0"
                  >
                    Inspect Routing <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{post.content}</p>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {post.metadata?.industry || post.industry || 'Analyzing...'}
                  </span>
                  <span className="text-emerald-500 font-semibold">
                    {post.notifiedCount} notified
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="text-sky-500 font-semibold">{post.commentsCount} comments</span>
                  {post.routingDecisions?.[0] && (
                    <TierBadge tier={post.routingDecisions[0].tier} />
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Real-Time Event Stream */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">Live Event Stream</h2>
            <Link to="/monitor" className="text-xs font-semibold text-indigo-500 hover:underline">
              Full Monitor
            </Link>
          </div>
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {liveEvents.slice(0, 14).map((evt) => (
              <div
                key={evt.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-indigo-500">{evt.eventType}</span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(evt.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {String(
                    evt.payload?.agentName ||
                      evt.payload?.title ||
                      evt.payload?.mainTopic ||
                      evt.aggregateId,
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
