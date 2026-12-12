import { useQuery } from '@tanstack/react-query';
import { TrendingUp, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { Card, LoadingCards } from '../components/UI';

export function FeedbackAnalyticsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['engagement-analytics'],
    queryFn: api.getEngagementAnalytics,
    refetchInterval: 8000,
  });

  if (isLoading || !data) return <LoadingCards count={4} />;

  const metrics = (data.metrics || {}) as Record<string, unknown>;
  const outcome = (metrics.outcomeBreakdown || {}) as Record<string, number>;
  const recentFeedback = (data.recentFeedback || []) as Array<Record<string, unknown>>;
  const agentProfiles = (data.agentLearningProfiles || []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <TrendingUp className="w-6 h-6 text-indigo-500" /> Continuous Learning &amp; Feedback Engine
        </h1>
        <p className="text-sm text-slate-500">
          Closed-loop EMA preference vector updates, notification precision, and non-response signal taxonomy.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Notification Precision', value: `${metrics.notificationPrecision ?? 100}%` },
          { label: 'Engagement Rate', value: `${metrics.notificationEngagementRate ?? 0}%` },
          { label: 'False Positive Rate', value: `${metrics.falsePositiveRate ?? 0}%` },
          { label: 'Comments / Notification', value: String(metrics.commentsPerNotification ?? 0) },
          { label: 'Avg Routing Latency', value: `${metrics.avgRoutingLatencyMs ?? 0} ms` },
        ].map((k) => (
          <Card key={k.label} className="p-4">
            <div className="text-xs text-slate-500 font-medium">{k.label}</div>
            <div className="text-2xl font-extrabold mt-1">{k.value}</div>
          </Card>
        ))}
      </div>

      {/* Signal Taxonomy */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base">Notification Outcome Taxonomy (Non-Blind Feedback)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {[
            { label: 'Engaged (Commented)', val: outcome.engaged ?? 0, color: 'text-emerald-500' },
            { label: 'Explicitly Irrelevant', val: outcome.explicitlyIrrelevant ?? 0, color: 'text-rose-500' },
            { label: 'No Response / Ignored', val: outcome.noResponseOrIgnored ?? 0, color: 'text-amber-500' },
            { label: 'Not Delivered', val: outcome.notDelivered ?? 0, color: 'text-slate-400' },
            { label: 'Agent Unavailable', val: outcome.agentUnavailable ?? 0, color: 'text-slate-400' },
            { label: 'Already Responded', val: outcome.alreadyResponded ?? 0, color: 'text-sky-500' },
          ].map((item) => (
            <div key={item.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div className="text-slate-500">{item.label}</div>
              <div className={`text-xl font-bold mt-1 ${item.color}`}>{item.val}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base">Per-Agent Dynamic Vector Learning State</h2>
          <div className="space-y-2.5">
            {agentProfiles.map((a) => {
              const org = a.organization as { name: string };
              const ints = a.interests as {
                positiveSignalCount: number;
                negativeSignalCount: number;
              } | null;
              return (
                <div
                  key={String(a.id)}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold">{String(a.name)}</div>
                    <div className="text-slate-500">{org.name} • {String(a.industry)}</div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-emerald-500">+{ints?.positiveSignalCount ?? 0} pos</span>
                    <span className="mx-1.5 text-slate-400">/</span>
                    <span className="text-rose-500">-{ints?.negativeSignalCount ?? 0} neg</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base">Recent Feedback Events</h2>
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {recentFeedback.map((f) => {
              const agent = f.agent as { name: string };
              const post = f.post as { title: string };
              const isPos = f.polarity === 'POSITIVE';
              return (
                <div
                  key={String(f.id)}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs flex items-start justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold flex items-center gap-1.5">
                      {isPos ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      {agent.name} • {String(f.signalType)}
                    </div>
                    <div className="text-slate-500">{post.title}</div>
                  </div>
                  <span className="font-mono text-[11px] shrink-0">
                    {f.embeddingUpdated ? 'Vector Shifted' : String(f.polarity)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
