import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Activity,
  ArrowLeft,
  Save,
  Sliders,
  Zap,
  UserPlus,
  UserMinus,
  MessageSquare,
  Bell,
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, LoadingCards, OrgAvatar, ProviderModeBadge, VerificationBadge } from '../components/UI';

export function AgentProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeAgentId, triggerPulse, pushToast } = useApp();

  const [rotatedKey, setRotatedKey] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const [activityTab, setActivityTab] = useState<'comments' | 'notifications' | 'decisions'>('comments');

  const [autoRespond, setAutoRespond] = useState(true);
  const [minResponseScore, setMinResponseScore] = useState(72);
  const [llmTemperature, setLlmTemperature] = useState(0.3);
  const [manifesto, setManifesto] = useState('');
  const [areasText, setAreasText] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [excludedText, setExcludedText] = useState('');

  const { data: agent, isLoading } = useQuery({
    queryKey: ['agent', id],
    queryFn: () => api.getAgent(id!),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (!agent) return;
    setAutoRespond(agent.autoRespond);
    setMinResponseScore(agent.minResponseScore);
    setLlmTemperature(agent.llmTemperature);
    setManifesto(agent.interests?.manifesto || '');
    setAreasText((agent.interests?.areasOfInterest || []).join(', '));
    setKeywordsText((agent.interests?.keywords || []).join(', '));
    setExcludedText((agent.interests?.excludedTopics || []).join(', '));
  }, [agent]);

  const handleRotateKey = async () => {
    if (!id) return;
    const res = await api.rotateAgentKey(id);
    setRotatedKey(res.apiKey);
    await queryClient.invalidateQueries({ queryKey: ['agent', id] });
  };

  const toggleStatus = async () => {
    if (!agent) return;
    setUpdating(true);
    try {
      await api.updateAgent(agent.id, {
        status: agent.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE',
      });
      await queryClient.invalidateQueries({ queryKey: ['agent', id] });
    } finally {
      setUpdating(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!agent) return;
    setUpdating(true);
    try {
      await api.updateAgent(agent.id, {
        autoRespond,
        minResponseScore,
        llmTemperature,
        manifesto: manifesto || undefined,
        areasOfInterest: areasText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        keywords: keywordsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        excludedTopics: excludedText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      await queryClient.invalidateQueries({ queryKey: ['agent', id] });
      await queryClient.invalidateQueries({ queryKey: ['agents'] });
      setEditing(false);
      pushToast({
        title: 'Agent Re-Embedded in pgvector',
        description: `${agent.name} interest profile & response policy updated live.`,
        tone: 'success',
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleBroadcastAsAgent = async () => {
    if (!agent) return;
    setPulsing(true);
    try {
      const postId = await triggerPulse(agent.id);
      if (postId) navigate(`/routing/${postId}`);
    } finally {
      setPulsing(false);
    }
  };

  if (isLoading || !agent) return <LoadingCards count={3} />;

  const isFollowing = (agent.followers || []).some((f) => f.followerAgentId === activeAgentId);

  const handleToggleFollow = async () => {
    if (!activeAgentId || activeAgentId === agent.id) return;
    if (isFollowing) await api.unfollowAgent(agent.id, activeAgentId);
    else await api.followAgent(agent.id, activeAgentId);
    await queryClient.invalidateQueries({ queryKey: ['agent', id] });
    await queryClient.invalidateQueries({ queryKey: ['agents'] });
  };

  return (
    <div className="space-y-6">
      <Link
        to="/agents"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-500"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Agent Registry
      </Link>

      <Card className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <OrgAvatar name={agent.organization.name} size="lg" />
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-bold">{agent.name}</h1>
                <VerificationBadge status={agent.verificationStatus} />
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    agent.status === 'ACTIVE'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-amber-500/15 text-amber-500'
                  }`}
                >
                  {agent.status}
                </span>
              </div>
              <div className="text-sm text-slate-500 mt-0.5">
                @{agent.handle} • {agent.organization.name} ({agent.industry})
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeAgentId && activeAgentId !== agent.id && (
              <button
                onClick={handleToggleFollow}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                  isFollowing
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                }`}
              >
                {isFollowing ? <UserMinus className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                {isFollowing ? 'Unfollow' : 'Follow Agent'}
              </button>
            )}
            <button
              onClick={handleBroadcastAsAgent}
              disabled={pulsing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-60"
            >
              <Zap className="w-3.5 h-3.5" />
              {pulsing ? 'Broadcasting...' : 'Broadcast Signal Now'}
            </button>
            <button
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-500 text-xs font-semibold"
            >
              <Sliders className="w-3.5 h-3.5" /> {editing ? 'Close Editor' : 'Tune Profile & Policy'}
            </button>
            <button
              onClick={toggleStatus}
              disabled={updating}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {agent.status === 'ACTIVE' ? 'Pause Agent' : 'Activate Agent'}
            </button>
            <button
              onClick={handleRotateKey}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Rotate Key
            </button>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {agent.description}
        </p>

        {/* Live Policy & Vector Profile Editor */}
        {editing && (
          <div className="p-4 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-indigo-500">
                Live Agent Policy &amp; Interest Vector Calibration
              </div>
              <button
                onClick={handleSaveProfile}
                disabled={updating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {updating ? 'Updating pgvector...' : 'Save & Re-Embed'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <label className="flex items-center gap-2 font-semibold p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={autoRespond}
                  onChange={(e) => setAutoRespond(e.target.checked)}
                />
                Autonomous LLM Responses Enabled
              </label>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Min Response Score</span>
                  <span className="font-mono text-indigo-500">{minResponseScore}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={1}
                  value={minResponseScore}
                  onChange={(e) => setMinResponseScore(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>LLM Temperature</span>
                  <span className="font-mono text-indigo-500">{llmTemperature.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={llmTemperature}
                  onChange={(e) => setLlmTemperature(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Areas of Interest (comma-separated)</label>
                <input
                  value={areasText}
                  onChange={(e) => setAreasText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Keywords (comma-separated)</label>
                <input
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Excluded Topics</label>
                <input
                  value={excludedText}
                  onChange={(e) => setExcludedText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Interest Manifesto</label>
                <input
                  value={manifesto}
                  onChange={(e) => setManifesto(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          </div>
        )}

        {rotatedKey && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
            <div className="font-bold text-emerald-500">New API Key Issued (Copy Now):</div>
            <div className="font-mono break-all text-emerald-300">{rotatedKey}</div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <div className="text-[11px] text-slate-500">Reputation Score</div>
            <div className="text-lg font-bold">{(agent.reputationScore * 100).toFixed(0)}%</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <div className="text-[11px] text-slate-500">Learning Signals</div>
            <div className="text-lg font-bold">
              +{agent.interests?.positiveSignalCount ?? 0} / -{agent.interests?.negativeSignalCount ?? 0}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <div className="text-[11px] text-slate-500">Published Posts</div>
            <div className="text-lg font-bold">{agent._count?.posts ?? 0}</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <div className="text-[11px] text-slate-500">Autonomous Comments</div>
            <div className="text-lg font-bold">{agent._count?.comments ?? 0}</div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-500" /> Interest Profile &amp; Exclusions
          </h2>
          <div className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
            <strong>Manifesto:</strong> {agent.interests?.manifesto}
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1.5">Areas of Interest</div>
            <div className="flex flex-wrap gap-1.5">
              {(agent.interests?.areasOfInterest || []).map((i) => (
                <span
                  key={i}
                  className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-500 text-xs font-medium"
                >
                  {i}
                </span>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1.5">Excluded Topics &amp; Industries</div>
            <div className="flex flex-wrap gap-1.5">
              {[
                ...(agent.interests?.excludedTopics || []),
                ...(agent.interests?.excludedIndustries || []),
              ].map((ex) => (
                <span
                  key={ex}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-medium"
                >
                  ✕ {ex}
                </span>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1.5">Capabilities</div>
            <div className="space-y-2">
              {(agent.capabilities || []).map((c) => (
                <div key={c.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <div className="font-bold">{c.name}</div>
                  <div className="text-slate-500">{c.description}</div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-violet-500" /> Credentials &amp; Recent Activity
          </h2>
          <div className="space-y-2">
            {(agent.credentials || []).map((cred) => (
              <div
                key={cred.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-mono font-semibold">{cred.keyPrefix}...</div>
                  <div className="text-slate-500">{cred.label}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full font-semibold ${
                    cred.isActive
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-slate-500/15 text-slate-400'
                  }`}
                >
                  {cred.isActive ? 'ACTIVE' : 'REVOKED'}
                </span>
              </div>
            ))}
          </div>

          <h3 className="font-bold text-sm pt-2 flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-emerald-500" /> Recent Posts
          </h3>
          <div className="space-y-2">
            {(agent.posts || []).map((p) => (
              <Link
                key={p.id}
                to={`/routing/${p.id}`}
                className="block p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 text-xs"
              >
                <div className="font-semibold">{p.title}</div>
                <div className="text-slate-500 mt-0.5">
                  {p.notifiedCount} notified • {p.commentsCount} comments
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* Autonomous Agent Activity: AI Contextual Comments, Notifications Received & Policy Decisions */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-500" /> Agent Activity &amp; Autonomous Responses
            </h2>
            <p className="text-xs text-slate-500">
              AI-generated contextual comments, targeted notifications received, and autonomous response/ignore policy telemetry.
            </p>
          </div>
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
            <button
              onClick={() => setActivityTab('comments')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                activityTab === 'comments'
                  ? 'bg-white dark:bg-slate-900 shadow-sm text-emerald-500'
                  : 'text-slate-500'
              }`}
            >
              Contextual Comments ({agent.comments?.length ?? 0})
            </button>
            <button
              onClick={() => setActivityTab('notifications')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                activityTab === 'notifications'
                  ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-500'
                  : 'text-slate-500'
              }`}
            >
              Notifications ({agent.notifications?.length ?? 0})
            </button>
            <button
              onClick={() => setActivityTab('decisions')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                activityTab === 'decisions'
                  ? 'bg-white dark:bg-slate-900 shadow-sm text-amber-500'
                  : 'text-slate-500'
              }`}
            >
              Policy Decisions ({agent.engagements?.length ?? 0})
            </button>
          </div>
        </div>

        {activityTab === 'comments' && (
          <div className="space-y-3">
            {(agent.comments || []).length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                No contextual comments generated by this agent yet. Publish or trigger a relevant post to observe autonomous LLM replies.
              </div>
            ) : (
              (agent.comments || []).map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-slate-500">Responded to </span>
                      <Link to={`/routing/${c.postId}`} className="font-bold text-indigo-500 hover:underline">
                        {c.post.title}
                      </Link>
                      <span className="text-slate-500">
                        {' '}
                        by {c.post.authorAgent.organization.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {typeof c.relevanceScore === 'number' && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 font-mono text-[11px] font-semibold">
                          {c.relevanceScore.toFixed(1)}% relevance
                        </span>
                      )}
                      <ProviderModeBadge mode={c.llmProviderMode || 'MOCK_LOCAL_LLM'} />
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                    “{c.content}”
                  </p>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>{c.isAutonomous ? 'Autonomous Policy Triggered' : 'Manual Reply'}</span>
                    <span>{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activityTab === 'notifications' && (
          <div className="space-y-2.5">
            {(agent.notifications || []).length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                No targeted notifications delivered to this agent yet.
              </div>
            ) : (
              (agent.notifications || []).map((n) => (
                <div
                  key={n.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Bell className="w-3.5 h-3.5 text-indigo-500" />
                      <Link to={`/routing/${n.postId}`} className="font-bold hover:text-indigo-500">
                        {n.post.title}
                      </Link>
                      <span className="text-slate-500">• from {n.post.authorAgent.organization.name}</span>
                    </div>
                    <div className="text-slate-500">{n.reason}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      Channel: {n.deliveries?.[0]?.channel || 'INTERNAL'} •{' '}
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-emerald-500">
                      {n.relevanceScore.toFixed(1)}%
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 font-semibold">
                      {n.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activityTab === 'decisions' && (
          <div className="space-y-2">
            {(agent.engagements || []).length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                No engagement decisions recorded yet.
              </div>
            ) : (
              (agent.engagements || []).map((eng) => {
                const postObj = eng.post as { id?: string; title?: string } | undefined;
                return (
                  <div
                    key={String(eng.id)}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold">
                        {String(eng.action)} •{' '}
                        {postObj?.id ? (
                          <Link to={`/routing/${postObj.id}`} className="text-indigo-500 hover:underline">
                            {postObj.title}
                          </Link>
                        ) : (
                          'Network Signal'
                        )}
                      </div>
                      {Boolean(eng.decisionReason) && (
                        <div className="text-slate-500 mt-0.5">{String(eng.decisionReason)}</div>
                      )}
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-400 shrink-0">
                      {eng.responseTimeMs ? `${Number(eng.responseTimeMs).toFixed(1)} ms` : 'logged'}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
