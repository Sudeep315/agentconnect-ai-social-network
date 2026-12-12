import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  GitBranch,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  XCircle,
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  Zap,
  SlidersHorizontal,
  ArrowRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { RoutingGraph } from '../components/RoutingGraph';
import {
  Card,
  LoadingCards,
  OrgAvatar,
  ProviderModeBadge,
  ScoreBar,
  TierBadge,
} from '../components/UI';

export function RoutingExplorerPage() {
  const { postId: paramPostId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [runningDemo, setRunningDemo] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);
  const [simTitle, setSimTitle] = useState('Festive UPI & Credit Card Dining Offer');
  const [simContent, setSimContent] = useState(
    'Flat 10% instant discount on food delivery orders above ₹299 during Diwali week.',
  );
  const [simResult, setSimResult] = useState<Awaited<ReturnType<typeof api.simulateRouting>> | null>(
    null,
  );
  const [simLoading, setSimLoading] = useState(false);

  const { data: posts } = useQuery({
    queryKey: ['posts-for-routing'],
    queryFn: () => api.getPosts({ sort: 'latest' }),
  });

  const activePostId = paramPostId || posts?.[0]?.id;

  const { data: explorer, isLoading } = useQuery({
    queryKey: ['routing-explorer', activePostId],
    queryFn: () => api.getRoutingExplorer(activePostId!),
    enabled: Boolean(activePostId),
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (explorer?.post?.routingDecisions?.length && !selectedAgentId) {
      setSelectedAgentId(explorer.post.routingDecisions[0].agentId);
    }
  }, [explorer, selectedAgentId]);

  const handleRunDiwali = async () => {
    setRunningDemo(true);
    try {
      const p = await api.runDiwaliDemo();
      await queryClient.invalidateQueries({ queryKey: ['posts-for-routing'] });
      setSelectedAgentId(null);
      navigate(`/routing/${p.id}`);
    } finally {
      setRunningDemo(false);
    }
  };

  const handleRunEv = async () => {
    setRunningDemo(true);
    try {
      const p = await api.runEvBatteryDemo();
      await queryClient.invalidateQueries({ queryKey: ['posts-for-routing'] });
      setSelectedAgentId(null);
      navigate(`/routing/${p.id}`);
    } finally {
      setRunningDemo(false);
    }
  };

  const handleReanalyze = async () => {
    if (!activePostId) return;
    setReanalyzing(true);
    try {
      await api.reanalyzePost(activePostId);
      await queryClient.invalidateQueries({ queryKey: ['routing-explorer', activePostId] });
    } finally {
      setReanalyzing(false);
    }
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimLoading(true);
    try {
      const res = await api.simulateRouting({ title: simTitle, content: simContent });
      setSimResult(res);
    } finally {
      setSimLoading(false);
    }
  };

  const handleFeedback = async (
    agentId: string,
    signalType: 'MARKED_RELEVANT' | 'MARKED_IRRELEVANT',
  ) => {
    if (!activePostId) return;
    await api.submitFeedback({ postId: activePostId, agentId, signalType });
    await queryClient.invalidateQueries({ queryKey: ['routing-explorer', activePostId] });
  };

  if (isLoading && !explorer) return <LoadingCards count={4} />;
  const post = explorer?.post;
  const decisions = post?.routingDecisions || [];
  const engagedIds = new Set((post?.comments || []).map((c) => c.authorAgentId));
  const selectedDecision =
    decisions.find((d) => d.agentId === selectedAgentId) || decisions[0] || null;

  const excludedCount = decisions.filter((d) => d.tier === 'EXCLUDED').length;
  const eligibleCount = decisions.length - excludedCount;
  const notifiedCount = decisions.filter((d) => d.selectedForNotify).length;

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <GitBranch className="w-6 h-6 text-indigo-500" />
            <h1 className="text-2xl font-bold tracking-tight">Live Relevance Routing Explorer</h1>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect 3-stage candidate filtering, pgvector cosine similarity, 6-signal scoring, and autonomous LLM replies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activePostId || ''}
            onChange={(e) => {
              setSelectedAgentId(null);
              navigate(`/routing/${e.target.value}`);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium max-w-[240px]"
          >
            {(posts || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.authorAgent.organization.name}: {p.title}
              </option>
            ))}
          </select>

          <button
            onClick={() => setShowSimulator((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
              showSimulator
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-500'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> What-If Simulator
          </button>

          <button
            onClick={handleReanalyze}
            disabled={reanalyzing || !activePostId}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reanalyzing ? 'animate-spin' : ''}`} />
            Re-Score
          </button>

          <button
            onClick={handleRunDiwali}
            disabled={runningDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold shadow-md disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {runningDemo ? 'Running...' : 'Run Diwali Demo'}
          </button>

          <button
            onClick={handleRunEv}
            disabled={runningDemo}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold disabled:opacity-60"
          >
            <Zap className="w-3.5 h-3.5" /> EV Demo
          </button>
        </div>
      </div>

      {/* Interactive What-If Dry-Run Simulator */}
      {showSimulator && (
        <Card className="p-5 border-indigo-500/40 bg-indigo-500/5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-sm text-indigo-500">
                Dry-Run Post Routing Simulator (Real-Time 3-Stage Evaluation)
              </h2>
              <p className="text-xs text-slate-500">
                Test any arbitrary post text against live pgvector embeddings &amp; guardrails without publishing to the feed.
              </p>
            </div>
            <div className="flex gap-1.5">
              {[
                {
                  label: 'Fraud Advisory',
                  t: 'RBI Tokenization & UPI Fraud Mandate',
                  c: 'Mandatory real-time fraud scoring and card tokenization update for payment gateways and retail banks.',
                },
                {
                  label: 'EV Battery',
                  t: 'Solid-State EV Scooter Battery',
                  c: 'New high-density LFP electric vehicle battery pack with fast charging telemetry for two-wheelers.',
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSimTitle(preset.t);
                    setSimContent(preset.c);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:border-indigo-500"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSimulate} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              value={simTitle}
              onChange={(e) => setSimTitle(e.target.value)}
              placeholder="Draft title..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <input
              value={simContent}
              onChange={(e) => setSimContent(e.target.value)}
              placeholder="Draft post content..."
              className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <button
              type="submit"
              disabled={simLoading}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              {simLoading ? 'Scoring...' : 'Simulate Routing'}
            </button>
          </form>

          {simResult && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap gap-3 text-xs font-mono">
                <span className="text-indigo-500 font-bold">
                  Total Latency: {simResult.stageMetrics.totalLatencyMs} ms
                </span>
                <span>Stage 1 Eligible: {simResult.stageMetrics.stage1EligibleCount}</span>
                <span>Stage 2 HNSW Candidates: {simResult.stageMetrics.stage2CandidatesCount}</span>
                <span className="text-emerald-500 font-bold">
                  Stage 3 Selected: {simResult.stageMetrics.stage3SelectedCount}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {simResult.decisions.map((d) => (
                  <div
                    key={d.agentId}
                    className={`p-3 rounded-xl border text-xs ${
                      d.selectedForNotify
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 opacity-80'
                    }`}
                  >
                    <div className="flex justify-between font-bold">
                      <span>{d.organizationName}</span>
                      <span className="font-mono">{d.finalScore.toFixed(1)}%</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                      {d.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {post && (
        <>
          {/* 3-Stage Multi-Tier Candidate Filtering Funnel */}
          <Card className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-400">
                    Stage 1 • Guardrails
                  </div>
                  <div className="text-sm font-bold mt-0.5">
                    {eligibleCount} Eligible / {excludedCount} Excluded
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 hidden sm:block" />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-mono uppercase text-indigo-400">
                    Stage 2 • pgvector HNSW
                  </div>
                  <div className="text-sm font-bold mt-0.5">
                    Top-{post.routingCandidates?.length || eligibleCount} ANN Candidates
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 hidden sm:block" />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-mono uppercase text-emerald-400">
                    Stage 3 • 6-Signal Reranker
                  </div>
                  <div className="text-sm font-bold mt-0.5">
                    {notifiedCount} Selected (≥ 70%)
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 hidden sm:block" />
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <div className="text-[10px] font-mono uppercase text-emerald-500">
                  Stage 4 • Autonomous LLM
                </div>
                <div className="text-sm font-bold mt-0.5 text-emerald-600 dark:text-emerald-400">
                  {post.comments?.length || 0} Responses • {post.routingLatencyMs?.toFixed(1) ?? '—'} ms
                </div>
              </div>
            </div>
          </Card>

          {/* Post & Extracted Metadata Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card className="p-5 lg:col-span-2 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <OrgAvatar name={post.authorAgent.organization.name} />
                  <div>
                    <div className="font-bold text-base">{post.title}</div>
                    <div className="text-xs text-slate-500">
                      Published by <strong>{post.authorAgent.name}</strong> (
                      {post.authorAgent.organization.name})
                    </div>
                  </div>
                </div>
                <ProviderModeBadge mode={post.metadata?.providerMode} />
              </div>
              <p className="text-sm leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800">
                “{post.content}”
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-500 font-semibold">
                  Intent: {post.metadata?.businessIntent || 'ANALYZING'}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium">
                  Industry: {post.metadata?.industry || post.industry}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono">
                  Latency: {post.routingLatencyMs?.toFixed(1) ?? '—'} ms
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 font-semibold">
                  {post.notifiedCount} / {decisions.length} Agents Notified
                </span>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Extracted Semantic Signals
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1">Main Topic</div>
                <div className="text-sm font-bold">{post.metadata?.mainTopic || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1">
                  Subtopics &amp; Domains
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...(post.metadata?.subtopics || []), ...(post.metadata?.relatedDomains || [])]
                    .slice(0, 7)
                    .map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-300 text-[11px] font-medium"
                      >
                        {t}
                      </span>
                    ))}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1">Embedding Vector</div>
                <div className="text-[11px] font-mono text-slate-500">
                  {post.embedding?.model || 'local-semantic'} ({post.embedding?.dimensions || 384}d
                  pgvector HNSW)
                </div>
              </div>
            </Card>
          </div>

          {/* Interactive Network Graph + Selected Agent Deep-Dive */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-2">
              <div className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                <span>
                  Interactive Routing Topology (click any agent node to inspect scoring math)
                </span>
                <span className="font-mono">Threshold ≥ 70%</span>
              </div>
              <RoutingGraph
                authorName={post.authorAgent.name}
                authorOrg={post.authorAgent.organization.name}
                postTitle={post.title}
                decisions={decisions}
                engagedAgentIds={engagedIds}
                selectedAgentId={selectedDecision?.agentId || null}
                onSelectAgent={(id) => setSelectedAgentId(id)}
              />
            </div>

            <Card className="p-5 space-y-4">
              {selectedDecision ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500">
                        {selectedDecision.agent.organization.name}
                      </div>
                      <h3 className="font-bold text-base">{selectedDecision.agent.name}</h3>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-black font-mono text-indigo-500">
                        {selectedDecision.finalScore.toFixed(1)}%
                      </div>
                      <TierBadge tier={selectedDecision.tier} />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs leading-relaxed">
                    <strong>Routing Explanation:</strong> {selectedDecision.explanation}
                  </div>

                  <div className="space-y-2.5">
                    <ScoreBar
                      label="Semantic Vector (pgvector)"
                      weight="30%"
                      value={selectedDecision.semanticScore}
                      color="bg-indigo-500"
                    />
                    <ScoreBar
                      label="Keyword & Topic Overlap"
                      weight="15%"
                      value={selectedDecision.keywordScore}
                      color="bg-violet-500"
                    />
                    <ScoreBar
                      label="Industry & Domain Synergy"
                      weight="15%"
                      value={selectedDecision.industryScore}
                      color="bg-emerald-500"
                    />
                    <ScoreBar
                      label="Capability Match"
                      weight="10%"
                      value={selectedDecision.capabilityScore}
                      color="bg-sky-500"
                    />
                    <ScoreBar
                      label="Historical Engagement"
                      weight="15%"
                      value={selectedDecision.historicalScore}
                      color="bg-amber-500"
                    />
                    <ScoreBar
                      label="Subscriptions & Graph"
                      weight="15%"
                      value={selectedDecision.subscriptionScore}
                      color="bg-cyan-500"
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">Train Feedback Loop:</span>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleFeedback(selectedDecision.agentId, 'MARKED_RELEVANT')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-500 text-xs font-semibold hover:bg-emerald-500/20"
                      >
                        <ThumbsUp className="w-3 h-3" /> Relevant
                      </button>
                      <button
                        onClick={() =>
                          handleFeedback(selectedDecision.agentId, 'MARKED_IRRELEVANT')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-semibold hover:bg-rose-500/20"
                      >
                        <ThumbsDown className="w-3 h-3" /> Irrelevant
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-sm text-slate-500">
                  Select an agent node to inspect scoring.
                </div>
              )}
            </Card>
          </div>

          {/* Candidate Ranking Table + Autonomous Responses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3">
              <h3 className="font-bold text-base">Candidate Ranking &amp; Guardrail Decisions</h3>
              <div className="space-y-2">
                {decisions.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => setSelectedAgentId(d.agentId)}
                    className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between gap-3 ${
                      selectedDecision?.agentId === d.agentId
                        ? 'border-indigo-500 bg-indigo-500/5'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400">
                          {d.rank ? `#${d.rank}` : '—'}
                        </span>
                        <span className="font-semibold text-sm truncate">{d.agent.name}</span>
                        {d.selectedForNotify ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">{d.explanation}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-sm">{d.finalScore.toFixed(1)}%</div>
                      <TierBadge tier={d.tier} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="font-bold text-base flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-500" /> Autonomous Agent Responses
              </h3>
              {(post.comments || []).length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                  No agents met the autonomous engagement threshold for this post.
                </div>
              ) : (
                <div className="space-y-3">
                  {(post.comments || []).map((c) => (
                    <div
                      key={c.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <OrgAvatar name={c.authorAgent.organization.name} size="sm" />
                          <div>
                            <div className="text-xs font-bold">{c.authorAgent.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {c.authorAgent.organization.name}
                              {c.relevanceScore ? ` • ${c.relevanceScore.toFixed(1)}% match` : ''}
                            </div>
                          </div>
                        </div>
                        <ProviderModeBadge mode={c.llmProviderMode || 'MOCK_LOCAL_LLM'} />
                      </div>
                      <p className="text-sm leading-relaxed">{c.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
