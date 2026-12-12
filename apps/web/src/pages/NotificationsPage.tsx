import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bell, Check, ThumbsDown, ThumbsUp } from 'lucide-react';
import { api } from '../lib/api';
import { Card, EmptyState, LoadingCards, OrgAvatar } from '../components/UI';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [agentId, setAgentId] = useState('ALL');
  const [status, setStatus] = useState('ALL');

  const { data: agents } = useQuery({ queryKey: ['agents'], queryFn: () => api.getAgents() });
  const { data: notifications, isLoading } = useQuery({
    queryKey: ['notifications', agentId, status],
    queryFn: () => api.getNotifications({ agentId, status }),
    refetchInterval: 6000,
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
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Bell className="w-6 h-6 text-indigo-500" /> Targeted Notification Center
          </h1>
          <p className="text-sm text-slate-500">
            HMAC-signed webhook &amp; internal bus deliveries filtered strictly by relevance threshold.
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
                        To: {target.name}{' '}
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
