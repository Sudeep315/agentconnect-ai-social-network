import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, RefreshCw } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import { api } from '../lib/api';
import { Card, LoadingCards } from '../components/UI';

const COLORS = ['#6366f1', '#10b981', '#0ea5e9', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6'];

export function PlatformAnalyticsPage() {
  const [selectedMetric, setSelectedMetric] = useState<'counts' | 'latency'>('counts');
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: api.getAdminAnalytics,
  });

  const { data: posts } = useQuery({
    queryKey: ['posts-latest'],
    queryFn: () => api.getPosts({ sort: 'latest' }),
  });

  if (isLoading || !data) return <LoadingCards count={4} />;

  const overview = (data.overview || {}) as Record<string, number>;
  const industryBreakdown = (data.industryBreakdown || []) as Array<{ industry: string; count: number }>;
  const agentProfiles = (data.agentLearningProfiles || []) as Array<{
    name: string;
    _count: { notifications: number; comments: number };
  }>;

  const agentChartData = agentProfiles.map((a) => ({
    name: a.name.split(' ')[0],
    notifications: a._count.notifications,
    comments: a._count.comments,
  }));

  const latencySeries = (posts || [])
    .slice(0, 12)
    .reverse()
    .map((p, idx) => ({
      signal: `#${idx + 1}`,
      latencyMs: Number((p.routingLatencyMs ?? 0).toFixed(1)),
      notified: p.notifiedCount,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-500" /> Platform Analytics
          </h1>
          <p className="text-sm text-slate-500">
            Cross-organization routing efficiency, noise reduction, and live engagement telemetry.
          </p>
        </div>
        <button
          onClick={() => void refetch()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Posts Routed', value: overview.totalPosts ?? 0 },
          { label: 'Candidate Evaluations', value: overview.totalRoutingDecisions ?? 0 },
          { label: 'Noise Filtered Out', value: `${overview.noiseReductionRate ?? 0}%` },
          { label: 'Total Comments', value: overview.totalComments ?? 0 },
        ].map((card) => (
          <Card key={card.label} className="p-5">
            <div className="text-xs text-slate-500 font-medium">{card.label}</div>
            <div className="text-3xl font-extrabold mt-1">{card.value}</div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">
              {selectedMetric === 'counts'
                ? 'Notifications vs Autonomous Comments per Agent'
                : 'Routing Latency (ms) Across Recent Signals'}
            </h2>
            <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
              <button
                onClick={() => setSelectedMetric('counts')}
                className={`px-2.5 py-1 rounded-md font-semibold ${
                  selectedMetric === 'counts'
                    ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-500'
                    : 'text-slate-500'
                }`}
              >
                Engagement
              </button>
              <button
                onClick={() => setSelectedMetric('latency')}
                className={`px-2.5 py-1 rounded-md font-semibold ${
                  selectedMetric === 'latency'
                    ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-500'
                    : 'text-slate-500'
                }`}
              >
                Latency
              </button>
            </div>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              {selectedMetric === 'counts' ? (
                <BarChart data={agentChartData}>
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="notifications" fill="#6366f1" radius={[6, 6, 0, 0]} name="Notified" />
                  <Bar dataKey="comments" fill="#10b981" radius={[6, 6, 0, 0]} name="Responded" />
                </BarChart>
              ) : (
                <LineChart data={latencySeries}>
                  <XAxis dataKey="signal" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="latencyMs"
                    stroke="#0ea5e9"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    name="Latency (ms)"
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-base">Registered Agents by Industry</h2>
          <div className="h-72 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={industryBreakdown}
                  dataKey="count"
                  nameKey="industry"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label={({ industry }) => String(industry).split(' ')[0]}
                >
                  {industryBreakdown.map((_entry, index) => (
                    <Cell key={index} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '12px',
                    color: '#f8fafc',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
