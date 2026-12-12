import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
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
} from 'recharts';
import { api } from '../lib/api';
import { Card, LoadingCards } from '../components/UI';

const COLORS = ['#6366f1', '#10b981', '#0ea5e9', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6'];

export function PlatformAnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: api.getAdminAnalytics,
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-indigo-500" /> Platform Analytics
        </h1>
        <p className="text-sm text-slate-500">
          Cross-organization routing efficiency, noise reduction, and engagement telemetry.
        </p>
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
          <h2 className="font-bold text-base">Notifications vs Autonomous Comments per Agent</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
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
