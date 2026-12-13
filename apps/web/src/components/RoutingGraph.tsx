import { useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Node,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { clsx } from 'clsx';
import { Play, RotateCcw, Layers, Orbit } from 'lucide-react';
import type { RoutingDecision } from '../lib/api';

function AuthorNode({
  data,
}: {
  data: { label: string; org: string; title: string; activeStage: number };
}) {
  return (
    <div
      className={clsx(
        'px-4 py-3 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xl shadow-indigo-500/30 border min-w-[205px] text-center transition-all duration-300',
        data.activeStage === 1
          ? 'ring-4 ring-indigo-300/60 scale-105 border-white'
          : 'border-indigo-300/40',
      )}
    >
      <Handle type="source" position={Position.Right} className="!bg-white" />
      <Handle type="source" position={Position.Left} id="left" className="!bg-white" />
      <Handle type="source" position={Position.Top} id="top" className="!bg-white" />
      <Handle type="source" position={Position.Bottom} id="bottom" className="!bg-white" />
      <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-100">
        Author Agent • {data.org}
      </div>
      <div className="font-bold text-sm mt-0.5">{data.label}</div>
      <div className="text-[11px] text-indigo-100/90 mt-1 line-clamp-1">{data.title}</div>
    </div>
  );
}

function StageGateNode({
  data,
}: {
  data: { title: string; subtitle: string; badge: string; active: boolean };
}) {
  return (
    <div
      className={clsx(
        'px-3.5 py-2.5 rounded-xl border backdrop-blur-md min-w-[165px] text-center transition-all duration-300',
        data.active
          ? 'bg-indigo-950/90 border-indigo-400 text-white ring-2 ring-indigo-400/50 scale-105 shadow-lg shadow-indigo-500/20'
          : 'bg-slate-900/90 border-slate-700 text-slate-300',
      )}
    >
      <Handle type="target" position={Position.Left} className="!bg-indigo-400" />
      <Handle type="source" position={Position.Right} className="!bg-indigo-400" />
      <div className="text-[10px] font-mono uppercase text-indigo-400 font-bold">{data.badge}</div>
      <div className="text-xs font-bold mt-0.5">{data.title}</div>
      <div className="text-[10px] text-slate-400 mt-0.5">{data.subtitle}</div>
    </div>
  );
}

function RecipientNode({
  data,
}: {
  data: {
    decision: RoutingDecision;
    engaged: boolean;
    selected: boolean;
    activeStage: number;
  };
}) {
  const { decision, engaged, selected, activeStage } = data;
  const isNotified = decision.selectedForNotify;
  const isExcluded = decision.tier === 'EXCLUDED';
  const dimForReplay =
    activeStage > 0 &&
    ((activeStage === 1 && !isExcluded) ||
      (activeStage === 2 && isExcluded) ||
      (activeStage === 4 && !engaged));

  return (
    <div
      className={clsx(
        'px-3.5 py-2.5 rounded-xl border backdrop-blur-md transition-all duration-300 min-w-[185px] cursor-pointer shadow-md hover:scale-[1.02]',
        selected && 'ring-2 ring-indigo-500',
        dimForReplay && 'opacity-35 scale-95',
        isNotified && engaged
          ? 'bg-emerald-950/85 border-emerald-400 text-emerald-50 shadow-emerald-500/20'
          : isNotified
            ? 'bg-sky-950/85 border-sky-400 text-sky-50 shadow-sky-500/20'
            : isExcluded
              ? 'bg-rose-950/65 border-rose-500/50 text-rose-100 opacity-80'
              : 'bg-slate-900/80 border-slate-700 text-slate-300 opacity-85',
      )}
    >
      <Handle type="target" position={Position.Left} className="!bg-slate-300" />
      <Handle type="target" position={Position.Right} id="right" className="!bg-slate-300" />
      <Handle type="target" position={Position.Top} id="top" className="!bg-slate-300" />
      <Handle type="target" position={Position.Bottom} id="bottom" className="!bg-slate-300" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wider font-semibold opacity-75">
          {decision.agent.organization.name}
        </span>
        <span
          className={clsx(
            'text-xs font-mono font-bold px-1.5 py-0.5 rounded',
            isNotified
              ? 'bg-emerald-500/20 text-emerald-300'
              : isExcluded
                ? 'bg-rose-500/20 text-rose-300'
                : 'bg-slate-700 text-slate-300',
          )}
        >
          {decision.finalScore.toFixed(0)}%
        </span>
      </div>
      <div className="text-xs font-bold mt-0.5 truncate">{decision.agent.name}</div>
      <div className="text-[10px] mt-1 flex items-center gap-1.5">
        {engaged ? (
          <span className="text-emerald-300 font-semibold">● Notified &amp; Commented</span>
        ) : isNotified ? (
          <span className="text-sky-300 font-semibold">● Notified</span>
        ) : isExcluded ? (
          <span className="text-rose-300">✕ Excluded</span>
        ) : (
          <span className="text-slate-400">○ Below Threshold</span>
        )}
      </div>
    </div>
  );
}

const nodeTypes = {
  authorNode: AuthorNode,
  stageGateNode: StageGateNode,
  recipientNode: RecipientNode,
};

const REPLAY_LABELS = [
  '',
  'Stage 1: SQL Guardrails & Exclusions',
  'Stage 2: pgvector HNSW Cosine ANN Search',
  'Stage 3: 6-Signal Reranker & Thresholding',
  'Stage 4: Autonomous LLM Response Dispatch',
];

export function RoutingGraph({
  authorName,
  authorOrg,
  postTitle,
  decisions,
  engagedAgentIds,
  selectedAgentId,
  onSelectAgent,
}: {
  authorName: string;
  authorOrg: string;
  postTitle: string;
  decisions: RoutingDecision[];
  engagedAgentIds: Set<string>;
  selectedAgentId: string | null;
  onSelectAgent: (agentId: string) => void;
}) {
  const [layoutMode, setLayoutMode] = useState<'radial' | 'pipeline'>('radial');
  const [edgeFilter, setEdgeFilter] = useState<'all' | 'notified' | 'filtered'>('all');
  const [replayStage, setReplayStage] = useState<number>(0);

  useEffect(() => {
    if (replayStage === 0) return;
    const timer = setTimeout(() => {
      setReplayStage((s) => (s >= 4 ? 0 : s + 1));
    }, 1500);
    return () => clearTimeout(timer);
  }, [replayStage]);

  const filteredDecisions = useMemo(() => {
    if (edgeFilter === 'notified') return decisions.filter((d) => d.selectedForNotify);
    if (edgeFilter === 'filtered') return decisions.filter((d) => !d.selectedForNotify);
    return decisions;
  }, [decisions, edgeFilter]);

  const { nodes, edges } = useMemo(() => {
    if (layoutMode === 'pipeline') {
      const builtNodes: Node[] = [
        {
          id: 'author',
          type: 'authorNode',
          position: { x: 20, y: 180 },
          data: { label: authorName, org: authorOrg, title: postTitle, activeStage: replayStage },
        },
        {
          id: 'stage-1',
          type: 'stageGateNode',
          position: { x: 270, y: 185 },
          data: {
            badge: 'Stage 1',
            title: 'SQL Guardrails',
            subtitle: `${decisions.filter((d) => d.tier !== 'EXCLUDED').length} Eligible`,
            active: replayStage === 1,
          },
        },
        {
          id: 'stage-2',
          type: 'stageGateNode',
          position: { x: 485, y: 185 },
          data: {
            badge: 'Stage 2',
            title: 'pgvector HNSW',
            subtitle: '384d Cosine ANN',
            active: replayStage === 2,
          },
        },
      ];

      const builtEdges: Edge[] = [
        {
          id: 'e-author-s1',
          source: 'author',
          target: 'stage-1',
          animated: replayStage === 1 || replayStage === 0,
          style: { stroke: '#818cf8', strokeWidth: 2 },
        },
        {
          id: 'e-s1-s2',
          source: 'stage-1',
          target: 'stage-2',
          animated: replayStage === 2 || replayStage === 0,
          style: { stroke: '#a78bfa', strokeWidth: 2 },
        },
      ];

      filteredDecisions.forEach((d, idx) => {
        const y = idx * 92;
        builtNodes.push({
          id: d.agentId,
          type: 'recipientNode',
          position: { x: 720, y },
          data: {
            decision: d,
            engaged: engagedAgentIds.has(d.agentId),
            selected: selectedAgentId === d.agentId,
            activeStage: replayStage,
          },
        });
        const isNotified = d.selectedForNotify;
        const isExcluded = d.tier === 'EXCLUDED';
        builtEdges.push({
          id: `edge-${d.agentId}`,
          source: isExcluded ? 'stage-1' : 'stage-2',
          target: d.agentId,
          animated: isNotified && (replayStage === 0 || replayStage >= 3),
          label: isExcluded ? 'EXCLUDED' : `${d.finalScore.toFixed(0)}%`,
          labelStyle: {
            fill: isNotified ? '#10b981' : isExcluded ? '#f43f5e' : '#94a3b8',
            fontWeight: 700,
            fontSize: 10,
          },
          labelBgStyle: { fill: '#0f172a', fillOpacity: 0.85 },
          style: {
            stroke: isNotified ? '#10b981' : isExcluded ? '#f43f5e' : '#64748b',
            strokeWidth: isNotified ? 2.4 : 1.2,
            strokeDasharray: isNotified ? undefined : '5 5',
          },
        });
      });

      return { nodes: builtNodes, edges: builtEdges };
    }

    // Radial Hub layout
    const centerX = 340;
    const centerY = 210;
    const radiusX = 275;
    const radiusY = 175;

    const builtNodes: Node[] = [
      {
        id: 'author',
        type: 'authorNode',
        position: { x: centerX - 102, y: centerY - 38 },
        data: { label: authorName, org: authorOrg, title: postTitle, activeStage: replayStage },
      },
    ];

    const builtEdges: Edge[] = [];
    const total = Math.max(1, filteredDecisions.length);

    filteredDecisions.forEach((d, idx) => {
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      const x = centerX + Math.cos(angle) * radiusX - 92;
      const y = centerY + Math.sin(angle) * radiusY - 35;

      builtNodes.push({
        id: d.agentId,
        type: 'recipientNode',
        position: { x, y },
        data: {
          decision: d,
          engaged: engagedAgentIds.has(d.agentId),
          selected: selectedAgentId === d.agentId,
          activeStage: replayStage,
        },
      });

      const isNotified = d.selectedForNotify;
      const isExcluded = d.tier === 'EXCLUDED';

      builtEdges.push({
        id: `edge-${d.agentId}`,
        source: 'author',
        target: d.agentId,
        animated: isNotified || replayStage === 2 || replayStage === 3,
        label: isExcluded ? 'EXCLUDED' : `${d.finalScore.toFixed(0)}%`,
        labelStyle: {
          fill: isNotified ? '#10b981' : isExcluded ? '#f43f5e' : '#94a3b8',
          fontWeight: 700,
          fontSize: 11,
        },
        labelBgStyle: {
          fill: '#0f172a',
          fillOpacity: 0.85,
        },
        style: {
          stroke: isNotified ? '#10b981' : isExcluded ? '#f43f5e' : '#64748b',
          strokeWidth: isNotified ? 2.5 : 1.25,
          strokeDasharray: isNotified ? undefined : '5 5',
        },
      });
    });

    return { nodes: builtNodes, edges: builtEdges };
  }, [
    layoutMode,
    authorName,
    authorOrg,
    postTitle,
    decisions,
    filteredDecisions,
    engagedAgentIds,
    selectedAgentId,
    replayStage,
  ]);

  return (
    <div className="space-y-2">
      {/* Interactive Graph Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLayoutMode('radial')}
            className={clsx(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition',
              layoutMode === 'radial'
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white',
            )}
          >
            <Orbit className="w-3 h-3" /> Radial Hub
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('pipeline')}
            className={clsx(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition',
              layoutMode === 'pipeline'
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white',
            )}
          >
            <Layers className="w-3 h-3" /> 3-Stage Pipeline
          </button>

          <button
            type="button"
            onClick={() => setReplayStage((s) => (s > 0 ? 0 : 1))}
            className={clsx(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ml-1',
              replayStage > 0
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'border-indigo-500/40 bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500/20',
            )}
          >
            {replayStage > 0 ? (
              <>
                <RotateCcw className="w-3 h-3" /> Stop Replay
              </>
            ) : (
              <>
                <Play className="w-3 h-3" /> Replay Pipeline
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 text-[11px]">
          {(['all', 'notified', 'filtered'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setEdgeFilter(mode)}
              className={clsx(
                'px-2 py-0.5 rounded-md font-semibold capitalize transition',
                edgeFilter === mode
                  ? 'bg-white dark:bg-slate-800 text-indigo-500 shadow-sm'
                  : 'text-slate-500',
              )}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {replayStage > 0 && (
        <div className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-xs font-semibold text-indigo-500 flex items-center justify-between">
          <span>{REPLAY_LABELS[replayStage]}</span>
          <span className="font-mono text-[11px]">Step {replayStage} / 4</span>
        </div>
      )}

      <div className="h-[460px] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          onNodeClick={(_evt, node) => {
            if (node.id !== 'author' && !node.id.startsWith('stage-')) {
              onSelectAgent(node.id);
            }
          }}
        >
          <Background color="#334155" gap={20} size={1} />
          <Controls />
        </ReactFlow>
      </div>
    </div>
  );
}
