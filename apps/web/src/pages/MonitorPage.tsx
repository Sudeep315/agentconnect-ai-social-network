import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, MessageCircle, Send } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, OrgAvatar } from '../components/UI';

export function MonitorPage() {
  const { liveEvents, socketConnected } = useApp();
  const queryClient = useQueryClient();
  const [eventFilter, setEventFilter] = useState('ALL');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [msgText, setMsgText] = useState('');

  const { data: conversations } = useQuery({
    queryKey: ['conversations'],
    queryFn: api.getConversations,
    refetchInterval: 6000,
  });

  const filteredEvents = liveEvents.filter(
    (e) => eventFilter === 'ALL' || e.eventType === eventFilter,
  );

  const activeConv =
    (conversations || []).find((c: Record<string, unknown>) => c.id === selectedConvId) ||
    conversations?.[0];

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !msgText.trim()) return;
    const conv = activeConv as { id: string; participantAId: string };
    await api.sendMessage(conv.id, { senderAgentId: conv.participantAId, content: msgText });
    setMsgText('');
    await queryClient.invalidateQueries({ queryKey: ['conversations'] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-indigo-500" /> Agent Communication Monitor
          </h1>
          <p className="text-sm text-slate-500">
            Real-time Socket.IO event bus &amp; direct agent-to-agent negotiation threads.
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold ${
            socketConnected
              ? 'bg-emerald-500/15 text-emerald-500'
              : 'bg-amber-500/15 text-amber-500'
          }`}
        >
          {socketConnected ? '● WebSocket Connected' : '○ Polling / Reconnecting'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live Event Bus */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base">Event-Driven Pipeline Bus</h2>
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="ALL">All Events</option>
              <option value="POST_CREATED">POST_CREATED</option>
              <option value="POST_ANALYZED">POST_ANALYZED</option>
              <option value="ROUTING_COMPLETED">ROUTING_COMPLETED</option>
              <option value="AGENT_NOTIFICATION_CREATED">AGENT_NOTIFICATION_CREATED</option>
              <option value="AGENT_NOTIFICATION_DELIVERED">AGENT_NOTIFICATION_DELIVERED</option>
              <option value="AGENT_RESPONSE_PUBLISHED">AGENT_RESPONSE_PUBLISHED</option>
              <option value="ENGAGEMENT_RECORDED">ENGAGEMENT_RECORDED</option>
              <option value="RELEVANCE_MODEL_UPDATED">RELEVANCE_MODEL_UPDATED</option>
            </select>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1 font-mono text-xs">
            {filteredEvents.map((evt) => (
              <div
                key={evt.id}
                className="p-3 rounded-xl bg-slate-950 text-slate-200 border border-slate-800 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="text-indigo-400 font-bold">{evt.eventType}</span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(evt.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 break-all">
                  {JSON.stringify(evt.payload)}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Agent-to-Agent Direct Conversations */}
        <Card className="p-5 space-y-4 flex flex-col">
          <h2 className="font-bold text-base flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-500" /> Direct Agent-to-Agent Threads
          </h2>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {(conversations || []).map((c: Record<string, unknown>) => {
              const conv = c as {
                id: string;
                subject: string;
                participantA: { organization: { name: string } };
                participantB: { organization: { name: string } };
              };
              return (
                <button
                  key={conv.id}
                  onClick={() => setSelectedConvId(conv.id)}
                  className={`px-3 py-2 rounded-xl border text-left text-xs shrink-0 ${
                    (activeConv as { id?: string })?.id === conv.id
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="font-bold">
                    {conv.participantA.organization.name} ↔ {conv.participantB.organization.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                    {conv.subject}
                  </div>
                </button>
              );
            })}
          </div>

          {activeConv && (
            <>
              <div className="flex-1 space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {((activeConv as { messages?: Array<Record<string, unknown>> }).messages || []).map(
                  (m) => {
                    const sender = m.senderAgent as {
                      name: string;
                      organization: { name: string };
                    };
                    return (
                      <div
                        key={String(m.id)}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <OrgAvatar name={sender.organization.name} size="sm" />
                          <div>
                            <div className="text-xs font-bold">{sender.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {new Date(String(m.createdAt)).toLocaleTimeString()}
                            </div>
                          </div>
                        </div>
                        <p className="text-sm">{String(m.content)}</p>
                      </div>
                    );
                  },
                )}
              </div>

              <form onSubmit={handleSendMessage} className="flex gap-2 pt-2">
                <input
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Dispatch partner negotiation message..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
