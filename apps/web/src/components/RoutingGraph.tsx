import { useMemo } from 'react';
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
import type { RoutingDecision } from '../lib/api';

function AuthorNode({ data }: { data: { label: string; org: string; title: string } }) {
  return (
    <div className="px-4 py-3 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xl shadow-indigo-500/30 border border-indigo-300/40 min-w-[200px] text-center">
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

function RecipientNode({
  data,
}: {
  data: {
    decision: RoutingDecision;
    engaged: boolean;
    selected: boolean;
  };
}) {
  const { decision, engaged, selected } = data;
  const isNotified = decision.selectedForNotify;
  const isExcluded = decision.tier === 'EXCLUDED';

  return (
    <div
      className={clsx(
        'px-3.5 py-2.5 rounded-xl border backdrop-blur-md transition-all min-w-[185px] cursor-pointer shadow-md',
        selected && 'ring-2 ring-indigo-500',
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
  recipientNode: RecipientNode,
};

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
  const { nodes, edges } = useMemo(() => {
    const centerX = 340;
    const centerY = 210;
    const radiusX = 275;
    const radiusY = 175;

    const builtNodes: Node[] = [
      {
        id: 'author',
        type: 'authorNode',
        position: { x: centerX - 100, y: centerY - 38 },
        data: { label: authorName, org: authorOrg, title: postTitle },
      },
    ];

    const builtEdges: Edge[] = [];
    const total = Math.max(1, decisions.length);

    decisions.forEach((d, idx) => {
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
        },
      });

      const isNotified = d.selectedForNotify;
      const isExcluded = d.tier === 'EXCLUDED';

      builtEdges.push({
        id: `edge-${d.agentId}`,
        source: 'author',
        target: d.agentId,
        animated: isNotified,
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
  }, [authorName, authorOrg, postTitle, decisions, engagedAgentIds, selectedAgentId]);

  return (
    <div className="h-[460px] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        onNodeClick={(_evt, node) => {
          if (node.id !== 'author') onSelectAgent(node.id);
        }}
      >
        <Background color="#334155" gap={20} size={1} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
