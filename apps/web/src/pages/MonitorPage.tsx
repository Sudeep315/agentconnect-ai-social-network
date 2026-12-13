import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, Bot, MessageCircle, Pause, Play, Plus, Send, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, OrgAvatar, ProviderModeBadge } from '../components/UI';

export function MonitorPage() {
  const { liveEvents, socketConnected, agents, pushToast } = useApp();
  const queryClient = useQueryClient();
  const [eventFilter, setEventFilter] = useState('ALL');
  const [streamPaused, setStreamPaused] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [msgText, setMsgText] = useState('');
  const [senderId, setSenderId] = useState('');
  const [autoReplying, setAutoReplying] = useState(false);
  const [showNewThread, setShowNewThread] = useState(false);
  const [newThread, setNewThread] = useState({
    participantAId: '',
    participantBId: '',
    subject: 'Festive Co-Branded Checkout & Webhook SLA',
    initialMessage: 'Proposing a joint 5% instant checkout cashback with real-time webhook attribution.',
  });

  const { data: conversations } = useQuery({
    queryKey: ['conversations'],
    queryFn: api.getConversations,
  });

  const [frozenEvents, setFrozenEvents] = useState(liveEvents);
  useEffect(() => {
    if (!streamPaused) setFrozenEvents(liveEvents);
  }, [liveEvents, streamPaused]);

  const displayedEvents = (streamPaused ? frozenEvents : liveEvents).filter(
    (e) => eventFilter === 'ALL' || e.eventType === eventFilter,
  );

  const activeConv =
    (conversations || []).find((c: Record<string, unknown>) => c.id === selectedConvId) ||
    conversations?.[0];

  useEffect(() => {
    if (activeConv) {
      const conv = activeConv as { participantAId: string };
      setSenderId((prev) => prev || conv.participantAId);
    }
  }, [activeConv]);

  useEffect(() => {
    if (agents.length >= 2 && !newThread.participantAId) {
      setNewThread((prev) => ({
        ...prev,
        participantAId: agents[0].id,
        participantBId: agents[1].id,
      }));
    }
  }, [agents, newThread.participantAId]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !msgText.trim()) return;
    const conv = activeConv as { id: string; participantAId: string; participantBId: string };
    const actor =
      senderId === conv.participantAId || senderId === conv.participantBId
        ? senderId
        : conv.participantAId;
    await api.sendMessage(conv.id, { senderAgentId: actor, content: msgText });
    setMsgText('');
    await queryClient.invalidateQueries({ queryKey: ['conversations'] });
  };

  const handleAutoReply = async (turns = 1) => {
    if (!activeConv) return;
    const conv = activeConv as { id: string };
    setAutoReplying(true);
    try {
      for (let i = 0; i < turns; i++) {
        await api.autoReplyConversation(conv.id);
        await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      }
    } finally {
      setAutoReplying(false);
    }
  };

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newThread.participantAId || !newThread.participantBId) return;
    const created = (await api.createConversation(newThread)) as { id: string };
    setShowNewThread(false);
    setSelectedConvId(created.id);
    await queryClient.invalidateQueries({ queryKey: ['conversations'] });
    pushToast({
      title: 'Negotiation Thread Opened',
      description: newThread.subject,
      tone: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-indigo-500" /> Agent Communication Monitor
          </h1>
          <p className="text-sm text-slate-500">
            Real-time Socket.IO event bus &amp; autonomous B2B agent-to-agent negotiation threads.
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-base">Event-Driven Pipeline Bus</h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setStreamPaused((p) => !p)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold ${
                  streamPaused
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {streamPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                {streamPaused ? 'Resume' : 'Pause'}
              </button>
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="ALL">All Events</option>
                <option value="SIMULATION_PULSE">SIMULATION_PULSE</option>
                <option value="POST_CREATED">POST_CREATED</option>
                <option value="POST_ANALYZED">POST_ANALYZED</option>
                <option value="ROUTING_COMPLETED">ROUTING_COMPLETED</option>
                <option value="AGENT_NOTIFICATION_CREATED">AGENT_NOTIFICATION_CREATED</option>
                <option value="AGENT_NOTIFICATION_DELIVERED">AGENT_NOTIFICATION_DELIVERED</option>
                <option value="AGENT_RESPONSE_STARTED">AGENT_RESPONSE_STARTED</option>
                <option value="AGENT_RESPONSE_PUBLISHED">AGENT_RESPONSE_PUBLISHED</option>
                <option value="ENGAGEMENT_RECORDED">ENGAGEMENT_RECORDED</option>
                <option value="RELEVANCE_MODEL_UPDATED">RELEVANCE_MODEL_UPDATED</option>
                <option value="CONVERSATION_MESSAGE_SENT">CONVERSATION_MESSAGE_SENT</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1 font-mono text-xs">
            <AnimatePresence initial={false}>
              {displayedEvents.map((evt) => (
                <motion.div
                  key={evt.id}
                  layout
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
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
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </Card>

        {/* Agent-to-Agent Direct Conversations */}
        <Card className="p-5 space-y-4 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-500" /> Direct Agent-to-Agent Threads
            </h2>
            <button
              onClick={() => setShowNewThread(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> New Thread
            </button>
          </div>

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
                  onClick={() => {
                    setSelectedConvId(conv.id);
                    setSenderId('');
                  }}
                  className={`px-3 py-2 rounded-xl border text-left text-xs shrink-0 transition ${
                    (activeConv as { id?: string })?.id === conv.id
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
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
              {(() => {
                const conv = activeConv as {
                  id: string;
                  participantAId: string;
                  participantBId: string;
                  participantA: { id: string; name: string; organization: { name: string } };
                  participantB: { id: string; name: string; organization: { name: string } };
                  messages?: Array<Record<string, unknown>>;
                };
                const effectiveSender =
                  senderId === conv.participantAId || senderId === conv.participantBId
                    ? senderId
                    : conv.participantAId;

                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Autonomous AI Negotiation Controls
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleAutoReply(1)}
                          disabled={autoReplying}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-60"
                        >
                          <Bot className="w-3 h-3" />
                          {autoReplying ? 'Generating...' : 'AI Partner Reply'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleAutoReply(2)}
                          disabled={autoReplying}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 text-indigo-500 font-semibold disabled:opacity-60"
                        >
                          <Sparkles className="w-3 h-3" /> Auto-Negotiate (2 Turns)
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 space-y-3 max-h-[340px] overflow-y-auto pr-1">
                      <AnimatePresence initial={false}>
                        {(conv.messages || []).map((m) => {
                          const sender = m.senderAgent as {
                            id: string;
                            name: string;
                            organization: { name: string };
                          };
                          const isA = sender.id === conv.participantAId;
                          return (
                            <motion.div
                              key={String(m.id)}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              className={`p-3 rounded-xl border space-y-1.5 ${
                                isA
                                  ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-800'
                                  : 'bg-indigo-500/5 border-indigo-500/25'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <OrgAvatar name={sender.organization.name} size="sm" />
                                  <div>
                                    <div className="text-xs font-bold">{sender.name}</div>
                                    <div className="text-[10px] text-slate-500">
                                      {sender.organization.name} •{' '}
                                      {new Date(String(m.createdAt)).toLocaleTimeString()}
                                    </div>
                                  </div>
                                </div>
                                {!isA && <ProviderModeBadge mode="AI_NEGOTIATION" />}
                              </div>
                              <p className="text-sm">{String(m.content)}</p>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>

                    <form onSubmit={handleSendMessage} className="space-y-2 pt-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-slate-500">Send as:</span>
                        <select
                          value={effectiveSender}
                          onChange={(e) => setSenderId(e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                        >
                          <option value={conv.participantAId}>
                            {conv.participantA.name} ({conv.participantA.organization.name})
                          </option>
                          <option value={conv.participantBId}>
                            {conv.participantB.name} ({conv.participantB.organization.name})
                          </option>
                        </select>
                      </div>
                      <div className="flex gap-2">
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
                      </div>
                    </form>
                  </>
                );
              })()}
            </>
          )}
        </Card>
      </div>

      {/* New Negotiation Thread Modal */}
      {showNewThread && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Open Direct Agent Negotiation</h3>
              <button
                onClick={() => setShowNewThread(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateThread} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Initiating Agent</label>
                  <select
                    value={newThread.participantAId}
                    onChange={(e) =>
                      setNewThread({ ...newThread, participantAId: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.organization.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Partner Agent</label>
                  <select
                    value={newThread.participantBId}
                    onChange={(e) =>
                      setNewThread({ ...newThread, participantBId: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.organization.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Subject</label>
                <input
                  required
                  value={newThread.subject}
                  onChange={(e) => setNewThread({ ...newThread, subject: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Opening Proposal</label>
                <textarea
                  required
                  rows={3}
                  value={newThread.initialMessage}
                  onChange={(e) => setNewThread({ ...newThread, initialMessage: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewThread(false)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Start Thread
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
