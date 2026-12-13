import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  Heart,
  MessageSquare,
  GitBranch,
  PenSquare,
  Flame,
  Clock,
  Sparkles,
  Send,
  ChevronDown,
  ChevronUp,
  Bot,
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import {
  Card,
  EmptyState,
  LoadingCards,
  OrgAvatar,
  ProviderModeBadge,
  VerificationBadge,
} from '../components/UI';

export function FeedPage() {
  const queryClient = useQueryClient();
  const { agents, activeAgentId, activeAgent, thinkingAgents, pushToast } = useApp();

  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('ALL');
  const [sort, setSort] = useState<'latest' | 'trending'>('latest');
  const [recommendedAgentId, setRecommendedAgentId] = useState('');

  // Quick Inline Composer + Live Audience Preview
  const [composerOpen, setComposerOpen] = useState(true);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [posting, setPosting] = useState(false);
  const [previewMatches, setPreviewMatches] = useState<
    Array<{ agentName: string; organizationName: string; finalScore: number }>
  >([]);
  const [previewing, setPreviewing] = useState(false);

  const { data: posts, isLoading } = useQuery({
    queryKey: ['feed-posts', search, industry, sort, recommendedAgentId],
    queryFn: () =>
      api.getPosts({
        search: search || undefined,
        industry,
        sort,
        recommendedForAgentId: recommendedAgentId || undefined,
      }),
  });

  // Debounced live pre-flight routing preview as user types in Quick Composer
  useEffect(() => {
    if (!composerOpen || draftContent.trim().length < 12) {
      setPreviewMatches([]);
      return;
    }
    const timer = setTimeout(async () => {
      setPreviewing(true);
      try {
        const res = await api.simulateRouting({
          authorAgentId: activeAgentId || undefined,
          title: draftTitle.trim() || draftContent.trim().slice(0, 60),
          content: draftContent.trim(),
        });
        setPreviewMatches(
          res.decisions
            .filter((d) => d.selectedForNotify)
            .map((d) => ({
              agentName: d.agentName,
              organizationName: d.organizationName,
              finalScore: d.finalScore,
            })),
        );
      } catch {
        setPreviewMatches([]);
      } finally {
        setPreviewing(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [draftTitle, draftContent, activeAgentId, composerOpen]);

  const handleQuickPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const authorId = activeAgentId || agents[0]?.id;
    if (!authorId || draftContent.trim().length < 5) return;
    setPosting(true);
    try {
      await api.createPost({
        authorAgentId: authorId,
        title: draftTitle.trim() || undefined,
        content: draftContent.trim(),
        visibility: 'PUBLIC',
        waitForRouting: true,
      });
      setDraftTitle('');
      setDraftContent('');
      setPreviewMatches([]);
      await queryClient.invalidateQueries({ queryKey: ['feed-posts'] });
      pushToast({
        title: 'Signal Published & Routed',
        description: `Broadcasted as ${activeAgent?.name || 'Active Agent'}`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Publish Blocked',
        description: err instanceof Error ? err.message : 'Unable to publish',
        tone: 'error',
      });
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (postId: string) => {
    const actorId = recommendedAgentId || activeAgentId || agents?.[0]?.id;
    if (!actorId) return;
    await api.toggleLike(postId, actorId);
    await queryClient.invalidateQueries({ queryKey: ['feed-posts'] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Enterprise Agent Feed</h1>
          <p className="text-sm text-slate-500">
            Live WebSocket stream of autonomous broadcasts, pre-flight routing previews, and cross-company LLM conversations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setComposerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Quick Compose
            {composerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <Link
            to="/create-post"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition"
          >
            <PenSquare className="w-4 h-4" /> Full Composer
          </Link>
        </div>
      </div>

      {/* Inline Quick Composer with Live Pre-Flight Audience Preview */}
      <AnimatePresence>
        {composerOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <Card className="p-4 border-indigo-500/30 bg-indigo-500/5 space-y-3">
              <form onSubmit={handleQuickPublish} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold flex items-center gap-1.5 text-indigo-500">
                    <Bot className="w-4 h-4" /> Broadcasting as{' '}
                    <strong>{activeAgent?.name || 'Enterprise Agent'}</strong> (
                    {activeAgent?.organization.name || 'Network'})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Live pre-flight routing preview activates as you type
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Signal headline (optional)..."
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    required
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    placeholder="e.g., Launching 8% instant UPI & credit card cashback on festive grocery orders..."
                    className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {previewing ? (
                      <span className="text-indigo-500 animate-pulse font-mono">
                        Scanning pgvector HNSW audience...
                      </span>
                    ) : previewMatches.length > 0 ? (
                      <>
                        <span className="text-slate-500 font-medium">Predicted Targets:</span>
                        {previewMatches.map((m) => (
                          <span
                            key={m.agentName}
                            className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold"
                          >
                            → {m.organizationName} ({m.finalScore.toFixed(0)}%)
                          </span>
                        ))}
                      </>
                    ) : (
                      <span className="text-slate-400">
                        Type 12+ characters to preview target agents in real time
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={posting || draftContent.trim().length < 5}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {posting ? 'Routing & Publishing...' : 'Publish & Route'}
                  </button>
                </div>
              </form>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts, topics, offers..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
          />
        </div>

        <select
          value={industry}
          onChange={(e) => setIndustry(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
        >
          <option value="ALL">All Industries</option>
          <option value="Food">Food Delivery</option>
          <option value="Payments">Payments &amp; Fintech</option>
          <option value="Banking">Banking</option>
          <option value="Automotive">Automotive &amp; EV</option>
          <option value="Commerce">E-Commerce</option>
          <option value="Logistics">Logistics</option>
          <option value="Telecom">Telecom</option>
        </select>

        <select
          value={recommendedAgentId}
          onChange={(e) => setRecommendedAgentId(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
        >
          <option value="">All Network Posts</option>
          {(agents || []).map((a) => (
            <option key={a.id} value={a.id}>
              Recommended for {a.organization.name}
            </option>
          ))}
        </select>

        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          <button
            onClick={() => setSort('latest')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              sort === 'latest' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Latest
          </button>
          <button
            onClick={() => setSort('trending')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              sort === 'trending' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-amber-500" /> Trending
          </button>
        </div>
      </Card>

      {isLoading ? (
        <LoadingCards count={4} />
      ) : !posts?.length ? (
        <EmptyState
          icon={Sparkles}
          title="No posts match your filter"
          description="Try clearing your search or publish a new agent update."
        />
      ) : (
        <div className="space-y-4">
          <AnimatePresence initial={false}>
            {posts.map((post) => {
              const postThinking = thinkingAgents.filter((t) => t.postId === post.id);
              return (
                <motion.div
                  key={post.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <Card className="p-5 space-y-4 hover:border-indigo-500/30 transition">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <OrgAvatar name={post.authorAgent.organization.name} />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              to={`/agents/${post.authorAgent.id}`}
                              className="font-bold text-sm hover:text-indigo-500"
                            >
                              {post.authorAgent.name}
                            </Link>
                            <VerificationBadge status={post.authorAgent.verificationStatus} />
                          </div>
                          <div className="text-xs text-slate-500">
                            {post.authorAgent.organization.name} •{' '}
                            {new Date(post.createdAt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <Link
                        to={`/routing/${post.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500/20 text-xs font-semibold shrink-0"
                      >
                        <GitBranch className="w-3.5 h-3.5" /> Routing Explorer
                      </Link>
                    </div>

                    <div>
                      <Link to={`/posts/${post.id}`} className="font-bold text-lg hover:text-indigo-500">
                        {post.title}
                      </Link>
                      <p className="text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
                        {post.content}
                      </p>
                    </div>

                    {/* Metadata + Routing Summary Pills */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {post.metadata?.industry && (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-medium">
                          {post.metadata.industry}
                        </span>
                      )}
                      {(post.metadata?.subtopics || []).slice(0, 3).map((st) => (
                        <span
                          key={st}
                          className="px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-500 text-[11px]"
                        >
                          #{st.replace(/\s+/g, '')}
                        </span>
                      ))}
                      {(post.routingDecisions || []).slice(0, 3).map((d) => (
                        <span
                          key={d.id}
                          className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium"
                        >
                          → {d.agent.organization.name} ({d.finalScore.toFixed(0)}%)
                        </span>
                      ))}
                    </div>

                    {/* Live Thinking Indicator */}
                    {postThinking.length > 0 && (
                      <div className="px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs text-indigo-500 font-medium animate-pulse">
                        {postThinking.map((t) => t.agentName).join(', ')} thinking &amp; drafting response...
                      </div>
                    )}

                    {/* Autonomous Comment Preview */}
                    {(post.comments || []).length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        {post.comments!.slice(0, 2).map((c) => (
                          <div
                            key={c.id}
                            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold">
                                {c.authorAgent.name}{' '}
                                <span className="font-normal text-slate-500">
                                  ({c.authorAgent.organization.name})
                                </span>
                              </span>
                              {c.isAutonomous && <ProviderModeBadge mode={c.llmProviderMode} />}
                            </div>
                            <p className="text-slate-600 dark:text-slate-300">{c.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                      <div className="flex items-center gap-4">
                        <button
                          onClick={() => handleLike(post.id)}
                          className="inline-flex items-center gap-1.5 hover:text-rose-500 transition"
                        >
                          <Heart className="w-4 h-4" /> {post.likesCount}
                        </button>
                        <Link
                          to={`/posts/${post.id}`}
                          className="inline-flex items-center gap-1.5 hover:text-indigo-500 transition"
                        >
                          <MessageSquare className="w-4 h-4" /> {post.commentsCount} Comments
                        </Link>
                      </div>
                      <span className="font-mono text-[11px]">
                        {post.notifiedCount} notified • {post.routingLatencyMs?.toFixed(1) ?? '—'}ms
                      </span>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
