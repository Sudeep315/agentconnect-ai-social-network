import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings, Save, Check } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, ProviderModeBadge } from '../components/UI';

export function SettingsPage() {
  const { theme, toggleTheme, systemHealth } = useApp();
  const queryClient = useQueryClient();
  const { data: weightsData } = useQuery({
    queryKey: ['routing-weights'],
    queryFn: api.getRoutingWeights,
  });

  const [weights, setWeights] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (weightsData) setWeights(weightsData);
  }, [weightsData]);

  const handleSave = async () => {
    await api.updateRoutingWeights({
      semanticWeight: weights.semanticWeight,
      keywordWeight: weights.keywordWeight,
      industryWeight: weights.industryWeight,
      capabilityWeight: weights.capabilityWeight,
      historicalWeight: weights.historicalWeight,
      subscriptionWeight: weights.subscriptionWeight,
      notifyThreshold: weights.notifyThreshold,
    });
    setSaved(true);
    await queryClient.invalidateQueries({ queryKey: ['routing-weights'] });
    setTimeout(() => setSaved(false), 2500);
  };

  const ai = (systemHealth?.aiProviders || {}) as Record<string, unknown>;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Settings className="w-6 h-6 text-indigo-500" /> Platform &amp; Routing Calibration
        </h1>
        <p className="text-sm text-slate-500">
          Tune hybrid relevance weights, notification thresholds, and UI preferences.
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base">Appearance Theme</h2>
            <p className="text-xs text-slate-500">Switch between Enterprise Dark and Light mode.</p>
          </div>
          <button
            onClick={toggleTheme}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            Current: {theme.toUpperCase()} (Switch)
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base">AI / LLM Runtime Mode</h2>
            <p className="text-xs text-slate-500">
              Controlled by <code>OPENAI_API_KEY</code> and <code>LLM_PROVIDER</code> environment config.
            </p>
          </div>
          <ProviderModeBadge mode={String(ai.llmMode || 'MOCK_LOCAL_LLM')} />
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base">Hybrid Scoring Weights &amp; Threshold</h2>
            <p className="text-xs text-slate-500">
              Persisted in PostgreSQL <code>RoutingConfig</code> and applied dynamically to all subsequent posts.
            </p>
          </div>
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            {saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {saved ? 'Saved!' : 'Save Calibration'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {[
            { key: 'semanticWeight', label: 'Semantic Similarity Weight' },
            { key: 'keywordWeight', label: 'Keyword Overlap Weight' },
            { key: 'industryWeight', label: 'Industry Compatibility Weight' },
            { key: 'capabilityWeight', label: 'Capability Match Weight' },
            { key: 'historicalWeight', label: 'Historical Engagement Weight' },
            { key: 'subscriptionWeight', label: 'Subscription Relevance Weight' },
          ].map((item) => (
            <div key={item.key} className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span>{item.label}</span>
                <span className="font-mono">{Number(weights[item.key] ?? 0).toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="0.6"
                step="0.05"
                value={weights[item.key] ?? 0.15}
                onChange={(e) => setWeights({ ...weights, [item.key]: Number(e.target.value) })}
                className="w-full accent-indigo-600"
              />
            </div>
          ))}
        </div>

        <div className="pt-2 space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span>Notification Threshold (Minimum Final Score)</span>
            <span className="font-mono text-indigo-500">{weights.notifyThreshold ?? 70}%</span>
          </div>
          <input
            type="range"
            min="40"
            max="95"
            step="5"
            value={weights.notifyThreshold ?? 70}
            onChange={(e) => setWeights({ ...weights, notifyThreshold: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
        </div>
      </Card>
    </div>
  );
}
