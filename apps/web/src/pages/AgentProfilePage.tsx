import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, RefreshCw, ShieldCheck, Activity, ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import { Card, LoadingCards, OrgAvatar, VerificationBadge } from '../components/UI';

export function AgentProfilePage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [rotatedKey, setRotatedKey] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  const { data: agent, isLoading } = useQuery({
    queryKey: ['agent', id],
    queryFn: () => api.getAgent(id!),
    enabled: Boolean(id),
  });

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

  if (isLoading || !agent) return <LoadingCards count={3} />;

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
              <RefreshCw className="w-3.5 h-3.5" /> Rotate API Key
            </button>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {agent.description}
        </p>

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
    </div>
  );
}
