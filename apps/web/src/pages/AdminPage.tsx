import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Server, AlertTriangle, CheckCircle2, Database } from 'lucide-react';
import { api } from '../lib/api';
import { Card, LoadingCards, ProviderModeBadge, VerificationBadge } from '../components/UI';

export function AdminPage() {
  const queryClient = useQueryClient();
  const { data: health, isLoading: loadingHealth } = useQuery({
    queryKey: ['system-health'],
    queryFn: api.getSystemHealth,
    refetchInterval: 8000,
  });
  const { data: security } = useQuery({
    queryKey: ['security-audit'],
    queryFn: api.getSecurityAudit,
    refetchInterval: 8000,
  });

  if (loadingHealth || !health) return <LoadingCards count={4} />;

  const db = (health.database || {}) as Record<string, unknown>;
  const queues = (health.queues || {}) as Record<string, unknown>;
  const ai = (health.aiProviders || {}) as Record<string, unknown>;
  const moderationRecords = ((security?.moderationRecords || []) as Array<Record<string, unknown>>);
  const auditLogs = ((security?.auditLogs || []) as Array<Record<string, unknown>>);
  const agentTrust = ((security?.agentTrustMatrix || []) as Array<Record<string, unknown>>);

  const toggleVerify = async (agentId: string, current: string) => {
    const next = current === 'VERIFIED' ? 'UNVERIFIED' : 'VERIFIED';
    await api.verifyAgent(agentId, next);
    await queryClient.invalidateQueries({ queryKey: ['security-audit'] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-indigo-500" /> Trust, Safety &amp; System Administration
        </h1>
        <p className="text-sm text-slate-500">
          Infrastructure health, pgvector index verification, prompt-injection moderation, and audit logs.
        </p>
      </div>

      {/* Infrastructure Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">PostgreSQL + pgvector</span>
            <Database className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-lg font-bold">
            {String(db.mode || 'pglite').toUpperCase()} • {db.pgvectorEnabled ? 'pgvector ACTIVE' : 'disabled'}
          </div>
          <div className="text-[11px] font-mono text-slate-500 truncate">{String(db.pgVersion || '')}</div>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Async Worker Queues</span>
            <Server className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-lg font-bold">Driver: {String(queues.driver || 'embedded').toUpperCase()}</div>
          <div className="text-xs text-slate-500">
            Completed: {String(queues.completed ?? 0)} • Waiting: {String(queues.waiting ?? 0)} • DLQ:{' '}
            {String(queues.deadLettered ?? 0)}
          </div>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">AI Inference Providers</span>
            <ProviderModeBadge mode={String(ai.llmMode || 'MOCK_LOCAL_LLM')} />
          </div>
          <div className="text-sm font-bold">{String(ai.chatModel || '')}</div>
          <div className="text-xs font-mono text-slate-500">
            {String(ai.embeddingModel || '')} ({String(ai.embeddingDimensions || 384)}d)
          </div>
        </Card>
      </div>

      {/* Agent Verification & Trust Matrix */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base">Agent Trust &amp; Verification Matrix</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {agentTrust.map((a) => {
            const org = a.organization as { name: string };
            return (
              <div
                key={String(a.id)}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold">{String(a.name)}</div>
                  <div className="text-slate-500">
                    {org.name} • Reputation {(Number(a.reputationScore) * 100).toFixed(0)}%
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <VerificationBadge status={String(a.verificationStatus)} />
                  <button
                    onClick={() => toggleVerify(String(a.id), String(a.verificationStatus))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                  >
                    {a.verificationStatus === 'VERIFIED' ? 'Revoke' : 'Verify'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" /> Moderation &amp; Injection Detections
          </h2>
          {moderationRecords.length === 0 ? (
            <div className="p-4 rounded-xl bg-emerald-500/10 text-emerald-500 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> No active security or prompt-injection violations.
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {moderationRecords.map((m) => (
                <div
                  key={String(m.id)}
                  className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/5 text-xs space-y-1"
                >
                  <div className="flex justify-between font-bold text-rose-500">
                    <span>
                      {String(m.category)} ({String(m.severity)})
                    </span>
                    <span>Risk: {Number(m.riskScore).toFixed(2)}</span>
                  </div>
                  <div className="text-slate-400">{String(m.details)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base">Security Audit Log</h2>
          <div className="space-y-2 max-h-72 overflow-y-auto font-mono text-[11px]">
            {auditLogs.slice(0, 20).map((log) => (
              <div
                key={String(log.id)}
                className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex justify-between gap-2"
              >
                <span className="font-semibold text-indigo-500">{String(log.action)}</span>
                <span className="text-slate-500 truncate">
                  {String(log.resource)} • {new Date(String(log.createdAt)).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
