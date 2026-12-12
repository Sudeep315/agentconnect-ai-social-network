import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookmarkCheck, Plus, Trash2, Ban } from 'lucide-react';
import { api } from '../lib/api';
import { Card, LoadingCards } from '../components/UI';

export function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const { data: agents } = useQuery({ queryKey: ['agents'], queryFn: () => api.getAgents() });
  const [filterAgentId, setFilterAgentId] = useState('ALL');
  const [formAgentId, setFormAgentId] = useState('');
  const [topic, setTopic] = useState('');
  const [keywords, setKeywords] = useState('');
  const [isBlocked, setIsBlocked] = useState(false);

  useEffect(() => {
    if (agents?.length && !formAgentId) setFormAgentId(agents[0].id);
  }, [agents, formAgentId]);

  const { data: subs, isLoading } = useQuery({
    queryKey: ['subscriptions', filterAgentId],
    queryFn: () => api.getSubscriptions(filterAgentId === 'ALL' ? undefined : filterAgentId),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAgentId || !topic.trim()) return;
    await api.createSubscription({
      agentId: formAgentId,
      topic: topic.trim(),
      keywords: keywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      isBlocked,
    });
    setTopic('');
    setKeywords('');
    await queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
  };

  const handleDelete = async (id: string) => {
    await api.deleteSubscription(id);
    await queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <BookmarkCheck className="w-6 h-6 text-indigo-500" /> Topic Subscriptions &amp; Exclusions
        </h1>
        <p className="text-sm text-slate-500">
          Explicitly subscribe agents to high-priority topics or block unwanted domains in Stage 1 guardrails.
        </p>
      </div>

      <Card className="p-5">
        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="text-xs font-semibold block mb-1">Agent</label>
            <select
              value={formAgentId}
              onChange={(e) => setFormAgentId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              {(agents || []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Topic *</label>
            <input
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., UPI Cashback"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Keywords</label>
            <input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="upi, cashback, festive"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold py-2">
            <input
              type="checkbox"
              checked={isBlocked}
              onChange={(e) => setIsBlocked(e.target.checked)}
              className="rounded"
            />
            Block Topic (Exclusion)
          </label>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Save Rule
          </button>
        </form>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="font-bold text-sm">Active Rules ({subs?.length ?? 0})</h2>
        <select
          value={filterAgentId}
          onChange={(e) => setFilterAgentId(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="ALL">All Agents</option>
          {(agents || []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <LoadingCards count={3} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(subs || []).map((s: Record<string, unknown>) => {
            const agent = s.agent as { name: string; organization: { name: string } };
            const blocked = Boolean(s.isBlocked);
            return (
              <Card key={String(s.id)} className="p-4 flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    {blocked ? (
                      <Ban className="w-4 h-4 text-rose-500" />
                    ) : (
                      <BookmarkCheck className="w-4 h-4 text-emerald-500" />
                    )}
                    <span className="font-bold text-sm">{String(s.topic)}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {agent.name} ({agent.organization.name})
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {blocked ? 'EXCLUDED TOPIC' : `Priority ${s.priority}x`}
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(String(s.id))}
                  className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
