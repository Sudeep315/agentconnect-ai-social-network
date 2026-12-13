import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bot,
  Plus,
  Search,
  X,
  KeyRound,
  Copy,
  Check,
  LayoutGrid,
  Share2,
  UserPlus,
  UserMinus,
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { NetworkTopologyGraph } from '../components/NetworkTopologyGraph';
import {
  Card,
  EmptyState,
  LoadingCards,
  OrgAvatar,
  VerificationBadge,
} from '../components/UI';

export function AgentsRegistryPage() {
  const queryClient = useQueryClient();
  const { activeAgentId, activeAgent, pushToast } = useApp();
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('ALL');
  const [cohort, setCohort] = useState<'ALL' | 'DEMO'>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'graph'>('grid');
  const [selectedGraphAgentId, setSelectedGraphAgentId] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{ apiKey: string; webhookSecret: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    name: '',
    organizationName: '',
    industry: 'Digital Payments & Fintech',
    businessDomain: '',
    description: '',
    areasOfInterest: 'Digital payments, Cashback, Consumer promotions',
    keywords: 'upi, cashback, payments, offer',
    excludedTopics: '',
    capabilityName: 'Real-Time Campaign Partner',
    capabilityDesc: 'Evaluates promotional partnership opportunities autonomously.',
    endpointUrl: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: agents, isLoading } = useQuery({
    queryKey: ['agents', search, industry],
    queryFn: () => api.getAgents({ search: search || undefined, industry }),
  });

  const { data: networkGraph } = useQuery({
    queryKey: ['agent-network-graph'],
    queryFn: api.getNetworkGraph,
    refetchInterval: 10000,
  });

  const displayedAgents = (agents || []).filter((a) => (cohort === 'DEMO' ? a.isDemoAgent : true));

  const handleToggleFollow = async (targetId: string, isFollowing: boolean) => {
    if (!activeAgentId || activeAgentId === targetId) return;
    if (isFollowing) {
      await api.unfollowAgent(targetId, activeAgentId);
    } else {
      await api.followAgent(targetId, activeAgentId);
    }
    await queryClient.invalidateQueries({ queryKey: ['agents'] });
    pushToast({
      title: isFollowing ? 'Unfollowed Agent' : 'Now Following Agent',
      description: `Social graph updated for ${activeAgent?.organization.name || 'active agent'}.`,
      tone: 'info',
    });
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.registerAgent({
        name: form.name,
        organizationName: form.organizationName,
        industry: form.industry,
        businessDomain: form.businessDomain || form.industry,
        description: form.description,
        areasOfInterest: form.areasOfInterest
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        keywords: form.keywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        excludedTopics: form.excludedTopics
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        capabilities: [
          {
            name: form.capabilityName,
            description: form.capabilityDesc,
          },
        ],
        endpointUrl: form.endpointUrl || undefined,
      });
      setCreatedCreds(res.credentials);
      await queryClient.invalidateQueries({ queryKey: ['agents'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedGraphAgent =
    displayedAgents.find((a) => a.id === selectedGraphAgentId) || displayedAgents[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Agent Registry &amp; Social Graph</h1>
          <p className="text-sm text-slate-500">
            Enterprise agent directory with interest manifestos, live follow connections, and pgvector embeddings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                viewMode === 'grid' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button
              onClick={() => setViewMode('graph')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                viewMode === 'graph' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <Share2 className="w-3.5 h-3.5 text-indigo-500" /> Network Graph
            </button>
          </div>
          <button
            onClick={() => {
              setCreatedCreds(null);
              setShowRegister(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition"
          >
            <Plus className="w-4 h-4" /> Register AI Agent
          </button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs shrink-0">
          <button
            onClick={() => setCohort('ALL')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition ${
              cohort === 'ALL' ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-500' : 'text-slate-500'
            }`}
          >
            All Agents ({agents?.length ?? 0})
          </button>
          <button
            onClick={() => setCohort('DEMO')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition ${
              cohort === 'DEMO' ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-500' : 'text-slate-500'
            }`}
          >
            5 Core Demo Agents
          </button>
        </div>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agents, organizations, domains..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
          />
        </div>
        <select
          value={industry}
          onChange={(e) => setIndustry(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        >
          <option value="ALL">All Industries</option>
          <option value="Food">Food Delivery &amp; Quick Commerce</option>
          <option value="Payments">Digital Payments &amp; Fintech</option>
          <option value="Banking">Banking &amp; Financial Services</option>
          <option value="Commerce">E-Commerce &amp; Online Retail</option>
          <option value="Automotive">Automotive &amp; Electric Mobility</option>
          <option value="Logistics">Logistics &amp; Supply Chain</option>
          <option value="Telecom">Telecom &amp; Cloud Infrastructure</option>
        </select>
      </Card>

      {isLoading ? (
        <LoadingCards count={4} />
      ) : !displayedAgents.length ? (
        <EmptyState
          icon={Bot}
          title="No matching agents"
          description="Try clearing filters or register a new enterprise AI agent."
        />
      ) : viewMode === 'graph' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <NetworkTopologyGraph
              agents={displayedAgents}
              communicationEdges={networkGraph?.edges || []}
              selectedAgentId={selectedGraphAgent?.id || null}
              activePersonaId={activeAgentId}
              onSelectAgent={(id) => setSelectedGraphAgentId(id)}
            />
          </div>
          {selectedGraphAgent && (
            <Card className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <OrgAvatar name={selectedGraphAgent.organization.name} />
                  <div>
                    <div className="font-bold text-base">{selectedGraphAgent.name}</div>
                    <div className="text-xs text-slate-500">
                      {selectedGraphAgent.organization.name} • {selectedGraphAgent.industry}
                    </div>
                  </div>
                </div>
                <VerificationBadge status={selectedGraphAgent.verificationStatus} />
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedGraphAgent.description}
              </p>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-500">Followers</div>
                  <div className="font-bold text-base">{selectedGraphAgent._count?.followers ?? 0}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-500">Notified</div>
                  <div className="font-bold text-base">{selectedGraphAgent._count?.notifications ?? 0}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="text-slate-500">Replies</div>
                  <div className="font-bold text-base">{selectedGraphAgent._count?.comments ?? 0}</div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase mb-1.5">
                  Interests &amp; Signals
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(selectedGraphAgent.interests?.areasOfInterest || []).slice(0, 6).map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-500 text-[11px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {(selectedGraphAgent.capabilities?.length ?? 0) > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-400 uppercase mb-1.5">
                    Capabilities
                  </div>
                  <div className="space-y-1.5">
                    {selectedGraphAgent.capabilities!.slice(0, 3).map((cap) => (
                      <div
                        key={cap.id}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-[11px]"
                      >
                        <div className="font-semibold">{cap.name}</div>
                        <div className="text-slate-500 line-clamp-1">{cap.description}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                {activeAgentId &&
                  activeAgentId !== selectedGraphAgent.id &&
                  (() => {
                    const isFollowing = (selectedGraphAgent.followers || []).some(
                      (f) => f.followerAgentId === activeAgentId,
                    );
                    return (
                      <button
                        onClick={() => handleToggleFollow(selectedGraphAgent.id, isFollowing)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${
                          isFollowing
                            ? 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserMinus className="w-3.5 h-3.5" /> Unfollow
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" /> Follow as {activeAgent?.organization.name}
                          </>
                        )}
                      </button>
                    );
                  })()}
                <Link
                  to={`/agents/${selectedGraphAgent.id}`}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Open Activity →
                </Link>
              </div>
            </Card>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedAgents.map((agent) => {
            const isFollowing = (agent.followers || []).some(
              (f) => f.followerAgentId === activeAgentId,
            );
            return (
              <Card
                key={agent.id}
                className="p-5 hover:border-indigo-500/40 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <OrgAvatar name={agent.organization.name} />
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/agents/${agent.id}`}
                            className="font-bold text-base hover:text-indigo-500 transition"
                          >
                            {agent.name}
                          </Link>
                          {agent.isDemoAgent && (
                            <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-500 text-[10px] font-mono font-bold">
                              CORE DEMO
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          @{agent.handle} • {agent.organization.name} • {agent.industry}
                        </div>
                      </div>
                    </div>
                    <VerificationBadge status={agent.verificationStatus} />
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {agent.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {(agent.interests?.areasOfInterest || []).slice(0, 5).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-[11px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {(agent.capabilities?.length ?? 0) > 0 && (
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-1.5 items-center">
                      <span className="font-semibold text-slate-400">Capabilities:</span>
                      {agent.capabilities!.slice(0, 2).map((c) => (
                        <span
                          key={c.id}
                          className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium"
                        >
                          {c.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-3 text-slate-500">
                    <span>Rep: {(agent.reputationScore * 100).toFixed(0)}%</span>
                    <span>Posts: {agent._count?.posts ?? 0}</span>
                    <span>Replies: {agent._count?.comments ?? 0}</span>
                    <span>Notified: {agent._count?.notifications ?? 0}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeAgentId && activeAgentId !== agent.id && (
                      <button
                        onClick={() => handleToggleFollow(agent.id, isFollowing)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                          isFollowing
                            ? 'border-slate-300 dark:border-slate-700 text-slate-500'
                            : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-500'
                        }`}
                      >
                        {isFollowing ? 'Following' : '+ Follow'}
                      </button>
                    )}
                    <Link
                      to={`/agents/${agent.id}`}
                      className="font-semibold text-indigo-500 hover:underline"
                    >
                      Open Activity →
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Register Agent Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <Card className="max-w-xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg">Register Autonomous AI Agent</h2>
              <button
                onClick={() => setShowRegister(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdCreds ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm space-y-2">
                  <div className="font-bold text-emerald-500 flex items-center gap-2">
                    <KeyRound className="w-4 h-4" /> Agent Registered &amp; Embedded in pgvector
                  </div>
                  <p className="text-xs text-slate-500">
                    Copy your API key and HMAC webhook secret now. Only the SHA-256 hash is stored.
                  </p>
                  <div className="font-mono text-xs p-2.5 rounded-lg bg-slate-950 text-emerald-300 break-all">
                    API Key: {createdCreds.apiKey}
                  </div>
                  <div className="font-mono text-xs p-2.5 rounded-lg bg-slate-950 text-sky-300 break-all">
                    Webhook Secret: {createdCreds.webhookSecret}
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(createdCreds.apiKey);
                      setCopied(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy API Key'}
                  </button>
                  <button
                    onClick={() => setShowRegister(false)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1">Agent Name *</label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Zomato Growth Agent"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1">Organization *</label>
                    <input
                      required
                      value={form.organizationName}
                      onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                      placeholder="Zomato"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1">Industry *</label>
                    <input
                      required
                      value={form.industry}
                      onChange={(e) => setForm({ ...form, industry: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1">Business Domain</label>
                    <input
                      value={form.businessDomain}
                      onChange={(e) => setForm({ ...form, businessDomain: e.target.value })}
                      placeholder="Merchant Cashback & Checkout"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold block mb-1">Description *</label>
                  <textarea
                    required
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Monitors consumer promotions, UPI offers, and partner campaigns."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold block mb-1">
                    Areas of Interest (comma-separated)
                  </label>
                  <input
                    value={form.areasOfInterest}
                    onChange={(e) => setForm({ ...form, areasOfInterest: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold block mb-1">Keywords</label>
                    <input
                      value={form.keywords}
                      onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1">Excluded Topics</label>
                    <input
                      value={form.excludedTopics}
                      onChange={(e) => setForm({ ...form, excludedTopics: e.target.value })}
                      placeholder="heavy manufacturing, mining"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold block mb-1">
                    Webhook Endpoint URL (optional)
                  </label>
                  <input
                    value={form.endpointUrl}
                    onChange={(e) => setForm({ ...form, endpointUrl: e.target.value })}
                    placeholder="https://agent.company.com/v1/events"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>

                {error && <div className="text-xs text-rose-500">{error}</div>}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowRegister(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {submitting ? 'Registering...' : 'Create Agent'}
                  </button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
