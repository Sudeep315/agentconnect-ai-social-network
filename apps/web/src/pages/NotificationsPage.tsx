import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bell,
  Check,
  ThumbsDown,
  ThumbsUp,
  Workflow,
  ShieldCheck,
  Cpu,
  GitBranch,
  Layers,
  Send,
  MessageSquare,
  ArrowRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { Card, EmptyState, LoadingCards, OrgAvatar, ProviderModeBadge } from '../components/UI';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [agentId, setAgentId] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [pipelinePostId, setPipelinePostId] = useState<string>('');

  const { data: agents } = useQuery({ queryKey: ['agents'], queryFn: () => api.getAgents() });
  const { data: notifications, isLoading } = useQuery({
    queryKey: ['notifications', agentId, status],
    queryFn: () => api.getNotifications({ agentId, status }),
    refetchInterval: 6000,
  });

  const { data: pipeline } = useQuery({
    queryKey: ['notification-pipeline', pipelinePostId],
    queryFn: () => api.getNotificationPipeline(pipelinePostId || undefined),
    refetchInterval: 5000,
  });

  const handleMarkRead = async (id: string) => {
    await api.markNotificationRead(id);
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleFeedback = async (
    postId: string,
    targetAgentId: string,
    signalType: 'MARKED_RELEVANT' | 'MARKED_IRRELEVANT',
  ) => {
    await api.submitFeedback({ postId, agentId: targetAgentId, signalType });
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    await queryClient.invalidateQueries({ queryKey: ['notification-pipeline'] });
  };

  const activePost = pipeline?.activePipeline?.post;
  const pipelineEvents = pipeline?.activePipeline?.events || [];
  const queueStats = pipeline?.queueStats;
  const eventTypes = new Set(pipelineEvents.map((e) => e.eventType));
  const deliveriesCount = (activePost?.notifications || []).reduce(
    (acc, n) => acc + (n.deliveries?.length || 0),
    0,
  );

  const lifecycleStages = activePost
    ? [
        {
          step: '01',
          title: 'Published & Sanitized',
          icon: ShieldCheck,
          done: eventTypes.has('POST_CREATED') || Boolean(activePost.id),
          detail: `${activePost.authorAgent.organization.name} • ${activePost.moderationStatus}`,
          meta: `Risk ${(activePost.metadata?.injectionRiskScore ?? 0).toFixed(2)}`,
        },
        {
          step: '02',
          title: 'Post Understanding',
          icon: Cpu,
          done: eventTypes.has('POST_ANALYZED') || Boolean(activePost.metadata),
          detail: activePost.metadata?.mainTopic || activePost.topic || 'Extracting...',
          meta: `${activePost.embedding?.dimensions || 384}d pgvector`,
        },
        {
          step: '03',
          title: '3-Stage Hybrid Router',
          icon: GitBranch,
          done: eventTypes.has('ROUTING_COMPLETED') || activePost.routingStatus === 'ROUTED',
          detail: `${activePost.notifiedCount} selected / ${activePost.routingDecisions?.length ?? 0} evaluated`,
          meta: `${activePost.routingLatencyMs?.toFixed(1) ?? '—'} ms`,
        },
        {
          step: '04',
          title: 'Async Job Queue',
          icon: Layers,
          done: (activePost.notifications?.length ?? 0) > 0 || activePost.routingStatus === 'ROUTED',
          detail: queueStats?.driver === 'redis' ? 'BullMQ + Redis' : 'Postgres Durable Queue',
          meta: `${queueStats?.completed ?? 0} jobs done`,
        },
        {
          step: '05',
          title: 'HMAC-SHA256 Delivery',
          icon: Send,
          done: eventTypes.has('AGENT_NOTIFICATION_DELIVERED') || deliveriesCount > 0,
          detail: `${deliveriesCount} signed deliveries`,
          meta: activePost.notifications?.[0]?.deliveries?.[0]?.channel || 'WEBHOOK_HMAC',
        },
        {
          step: '06',
          title: 'Autonomous Response',
          icon: MessageSquare,
          done: (activePost.comments?.length ?? 0) > 0 || eventTypes.has('AGENT_IGNORED_POST'),
          detail: `${activePost.comments?.length ?? 0} contextual replies`,
          meta: activePost.comments?.[0]?.llmProviderMode || 'POLICY_EVAL',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Bell className="w-6 h-6 text-indigo-500" /> Real-Time Notification Pipeline
          </h1>
          <p className="text-sm text-slate-500">
            End-to-end post lifecycle from publishing through 3-stage routing, BullMQ/Postgres queue dispatch, and HMAC-SHA256 delivery.
          </p>
        </div>

        <div className="flex gap-2">
          <select
            value={agentId}
            onChange={(e) => setAgentId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="ALL">All Agents</option>
            {(agents || []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="ENGAGED">Engaged</option>
            <option value="DELIVERED">Delivered</option>
            <option value="IGNORED">Ignored</option>
            <option value="READ">Read</option>
          </select>
        </div>
      </div>

      {/* End-to-End Post-to-Notification Lifecycle Pipeline */}
      {activePost && (
        <Card className="p-5 space-y-4 border-indigo-500/30">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                <Workflow className="w-4 h-4" /> Post-to-Notification Lifecycle Trace
              </div>
              <div className="text-sm font-bold mt-0.5">{activePost.title}</div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activePost.id}
                onChange={(e) => setPipelinePostId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[260px]"
              >
                {(pipeline?.posts || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.authorOrg}: {p.title}
                  </option>
                ))}
              </select>
              <ProviderModeBadge mode={activePost.metadata?.providerMode} />
              <Link
                to={`/routing/${activePost.id}`}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
              >
                Inspect Scores →
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            {lifecycleStages.map((st, idx) => {
              const Icon = st.icon;
              return (
                <div
                  key={st.step}
                  className={`relative p-3 rounded-xl border text-xs space-y-1.5 ${
                    st.done
                      ? 'border-emerald-500/35 bg-emerald-500/5'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold text-slate-400">
                      STEP {st.step}
                    </span>
                    <Icon
                      className={`w-3.5 h-3.5 ${st.done ? 'text-emerald-500' : 'text-slate-400'}`}
                    />
                  </div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">{st.title}</div>
                  <div className="text-[11px] text-slate-500 line-clamp-1">{st.detail}</div>
                  <div className="text-[10px] font-mono text-indigo-500">{st.meta}</div>
                  {idx < lifecycleStages.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 hidden lg:block absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 bg-white dark:bg-slate-950 rounded-full" />
                  )}
                </div>
              );
            })}
          </div>

          {/* Pipeline Event Log + Recipient Delivery Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Real-Time Pipeline Events ({pipelineEvents.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 text-[11px] font-mono">
                {pipelineEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white/80 dark:bg-slate-900/70"
                  >
                    <span className="text-indigo-500 font-semibold truncate">{ev.eventType}</span>
                    <span className="text-slate-400 shrink-0">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Targeted Recipients &amp; Exclusions
              </div>
              <div className="flex flex-wrap gap-2">
                {(activePost.routingDecisions || []).map((d) => (
                  <span
                    key={d.id}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      d.selectedForNotify
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : d.tier === 'EXCLUDED'
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {d.agent.organization.name}: {d.finalScore.toFixed(0)}%{' '}
                    {d.selectedForNotify ? '✓ Notified' : d.tier === 'EXCLUDED' ? '✕ Excluded' : '○ Filtered'}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      {isLoading ? (
        <LoadingCards count={4} />
      ) : !notifications?.length ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Publish a post or run the Diwali demo to observe targeted agent notifications."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n: Record<string, unknown>) => {
            const target = n.targetAgent as { id: string; name: string; organization: { name: string } };
            const post = n.post as {
              id: string;
              title: string;
              content: string;
              authorAgent: { name: string; organization: { name: string } };
            };
            const deliveries = (n.deliveries || []) as Array<{
              channel: string;
              status: string;
              hmacSignature?: string;
            }>;

            return (
              <Card key={String(n.id)} className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <OrgAvatar name={target.organization.name} size="sm" />
                    <div>
                      <div className="text-sm font-bold">
                        To:{' '}
                        <Link to={`/agents/${target.id}`} className="hover:text-indigo-500">
                          {target.name}
                        </Link>{' '}
                        <span className="text-xs font-mono text-emerald-500 ml-1">
                          ({Number(n.relevanceScore).toFixed(1)}% match)
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        From {post.authorAgent.name} ({post.authorAgent.organization.name}) •{' '}
                        {new Date(String(n.createdAt)).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/10 text-indigo-500">
                      {String(n.status)}
                    </span>
                    <button
                      onClick={() => handleMarkRead(String(n.id))}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Mark read"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl space-y-1">
                  <Link to={`/routing/${post.id}`} className="font-bold hover:text-indigo-500">
                    {post.title}
                  </Link>
                  <div className="text-slate-500">{String(n.reason)}</div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <div className="font-mono">
                    Channel: {deliveries[0]?.channel || 'INTERNAL'} • HMAC:{' '}
                    {deliveries[0]?.hmacSignature?.slice(0, 26) || 'signed'}...
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleFeedback(post.id, target.id, 'MARKED_RELEVANT')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-500 font-semibold"
                    >
                      <ThumbsUp className="w-3 h-3" /> Relevant
                    </button>
                    <button
                      onClick={() => handleFeedback(post.id, target.id, 'MARKED_IRRELEVANT')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 text-rose-500 font-semibold"
                    >
                      <ThumbsDown className="w-3 h-3" /> Irrelevant
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
