import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TrendingUp, CheckCircle2, AlertCircle, FlaskConical, ThumbsUp, ThumbsDown, ArrowRight } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { api, type RoutingDecision } from '../lib/api';
import { Card, LoadingCards } from '../components/UI';

export function FeedbackAnalyticsPage() {
  const queryClient = useQueryClient();
  const [polarityFilter, setPolarityFilter] = useState<'ALL' | 'POSITIVE' | 'NEGATIVE'>('ALL');
  const [expAgentId, setExpAgentId] = useState('');
  const [expPostId, setExpPostId] = useState('');
  const [expRunning, setExpRunning] = useState(false);
  const [expResult, setExpResult] = useState<{
    signalType: 'MARKED_RELEVANT' | 'MARKED_IRRELEVANT';
    agentName: string;
    postTitle: string;
    before: RoutingDecision;
    after: RoutingDecision;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['engagement-analytics'],
    queryFn: api.getEngagementAnalytics,
  });

  const { data: agents } = useQuery({
    queryKey: ['agents-feedback-lab'],
    queryFn: () => api.getAgents(),
  });

  const { data: posts } = useQuery({
    queryKey: ['posts-feedback-lab'],
    queryFn: () => api.getPosts({ sort: 'latest' }),
  });

  useEffect(() => {
    if (agents?.length && !expAgentId) {
      const delhivery = agents.find((a) => a.organization.name === 'Delhivery');
      setExpAgentId(delhivery?.id || agents[0].id);
    }
    if (posts?.length && !expPostId) {
      setExpPostId(posts[0].id);
    }
  }, [agents, posts, expAgentId, expPostId]);

  const runFeedbackExperiment = async (signalType: 'MARKED_RELEVANT' | 'MARKED_IRRELEVANT') => {
    const post = posts?.find((p) => p.id === expPostId);
    const agent = agents?.find((a) => a.id === expAgentId);
    if (!post || !agent || post.authorAgentId === agent.id) return;

    setExpRunning(true);
    try {
      const simBefore = await api.simulateRouting({
        authorAgentId: post.authorAgentId,
        title: post.title,
        content: post.content,
      });
      const before = simBefore.decisions.find((d) => d.agentId === agent.id);
      if (!before) return;

      await api.submitFeedback({
        postId: post.id,
        agentId: agent.id,
        signalType,
        notes: `Live Feedback Learning Lab (${signalType})`,
      });

      const simAfter = await api.simulateRouting({
        authorAgentId: post.authorAgentId,
        title: post.title,
        content: post.content,
      });
      const after = simAfter.decisions.find((d) => d.agentId === agent.id);
      if (!after) return;

      setExpResult({
        signalType,
        agentName: agent.name,
        postTitle: post.title,
        before,
        after,
      });
      await queryClient.invalidateQueries({ queryKey: ['engagement-analytics'] });
    } finally {
      setExpRunning(false);
    }
  };

  if (isLoading || !data) return <LoadingCards count={4} />;

  const metrics = (data.metrics || {}) as Record<string, unknown>;
  const outcome = (metrics.outcomeBreakdown || {}) as Record<string, number>;
  const recentFeedback = (data.recentFeedback || []) as Array<Record<string, unknown>>;
  const agentProfiles = (data.agentLearningProfiles || []) as Array<Record<string, unknown>>;

  const filteredFeedback = recentFeedback.filter(
    (f) => polarityFilter === 'ALL' || f.polarity === polarityFilter,
  );

  const vectorChartData = agentProfiles.map((a) => {
    const ints = a.interests as { positiveSignalCount: number; negativeSignalCount: number } | null;
    return {
      name: String(a.name).split(' ')[0],
      positive: ints?.positiveSignalCount ?? 0,
      negative: ints?.negativeSignalCount ?? 0,
    };
  });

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

      {/* Interactive Closed-Loop EMA Feedback Learning Lab */}
      <Card className="p-5 space-y-4 border-indigo-500/30 bg-indigo-500/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2 text-indigo-500">
              <FlaskConical className="w-4 h-4" /> Self-Improving Feedback Loop Lab (Live pgvector EMA Shift)
            </h2>
            <p className="text-xs text-slate-500">
              Apply explicit positive or negative feedback and immediately measure how <code className="font-mono">dynamicPrefEmbedding</code> shifts subsequent routing scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={expAgentId}
              onChange={(e) => setExpAgentId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              {(agents || []).map((a) => (
                <option key={a.id} value={a.id}>
                  Agent: {a.organization.name}
                </option>
              ))}
            </select>
            <select
              value={expPostId}
              onChange={(e) => setExpPostId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[230px]"
            >
              {(posts || []).map((p) => (
                <option key={p.id} value={p.id}>
                  Post: {p.title}
                </option>
              ))}
            </select>
            <button
              onClick={() => void runFeedbackExperiment('MARKED_RELEVANT')}
              disabled={expRunning || posts?.find((p) => p.id === expPostId)?.authorAgentId === expAgentId}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              <ThumbsUp className="w-3.5 h-3.5" /> Train Positive
            </button>
            <button
              onClick={() => void runFeedbackExperiment('MARKED_IRRELEVANT')}
              disabled={expRunning || posts?.find((p) => p.id === expPostId)?.authorAgentId === expAgentId}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              <ThumbsDown className="w-3.5 h-3.5" /> Train Negative
            </button>
          </div>
        </div>

        {posts?.find((p) => p.id === expPostId)?.authorAgentId === expAgentId && (
          <div className="text-xs text-amber-500">
            Select a candidate agent different from the post author to run the feedback shift experiment.
          </div>
        )}

        {expResult && (
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <strong>{expResult.agentName}</strong> on <em>“{expResult.postTitle}”</em>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full font-semibold ${
                  expResult.signalType === 'MARKED_RELEVANT'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-rose-500/15 text-rose-500'
                }`}
              >
                Signal: {expResult.signalType}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                {
                  label: 'pgvector Cosine',
                  before: (expResult.before.matchedSignals?.cosineRaw ?? 0).toFixed(4),
                  after: (expResult.after.matchedSignals?.cosineRaw ?? 0).toFixed(4),
                  delta: (
                    (expResult.after.matchedSignals?.cosineRaw ?? 0) -
                    (expResult.before.matchedSignals?.cosineRaw ?? 0)
                  ).toFixed(4),
                },
                {
                  label: 'Semantic Score',
                  before: `${expResult.before.semanticScore.toFixed(1)}%`,
                  after: `${expResult.after.semanticScore.toFixed(1)}%`,
                  delta: `${(expResult.after.semanticScore - expResult.before.semanticScore).toFixed(1)}%`,
                },
                {
                  label: 'Historical Score',
                  before: `${expResult.before.historicalScore.toFixed(1)}%`,
                  after: `${expResult.after.historicalScore.toFixed(1)}%`,
                  delta: `${(expResult.after.historicalScore - expResult.before.historicalScore).toFixed(1)}%`,
                },
                {
                  label: 'Final Relevance',
                  before: `${expResult.before.finalScore.toFixed(1)}%`,
                  after: `${expResult.after.finalScore.toFixed(1)}%`,
                  delta: `${(expResult.after.finalScore - expResult.before.finalScore).toFixed(1)}%`,
                },
              ].map((m) => {
                const pos = Number(m.delta.replace('%', '')) >= 0;
                return (
                  <div key={m.label} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                    <div className="text-slate-500">{m.label}</div>
                    <div className="font-mono font-bold flex items-center gap-1.5">
                      <span>{m.before}</span>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                      <span>{m.after}</span>
                    </div>
                    <div className={`font-mono text-[11px] font-semibold ${pos ? 'text-emerald-500' : 'text-rose-500'}`}>
                      Δ {pos ? '+' : ''}{m.delta}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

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

      {/* Live EMA Reinforcement Chart */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base">EMA Preference Shift Signals per Agent</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={vectorChartData}>
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  color: '#f8fafc',
                }}
              />
              <Bar dataKey="positive" fill="#10b981" radius={[6, 6, 0, 0]} name="Positive Shifts" />
              <Bar dataKey="negative" fill="#f43f5e" radius={[6, 6, 0, 0]} name="Negative Shifts" />
            </BarChart>
          </ResponsiveContainer>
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
                    <div className="text-slate-500">
                      {org.name} • {String(a.industry)}
                    </div>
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
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base">Recent Feedback Events</h2>
            <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
              {(['ALL', 'POSITIVE', 'NEGATIVE'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setPolarityFilter(p)}
                  className={`px-2 py-0.5 rounded-md font-semibold ${
                    polarityFilter === p
                      ? 'bg-white dark:bg-slate-900 text-indigo-500 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {filteredFeedback.map((f) => {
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
