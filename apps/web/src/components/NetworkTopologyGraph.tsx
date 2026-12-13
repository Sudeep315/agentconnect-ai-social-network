import { useMemo, useState } from 'react';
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
import type { Agent } from '../lib/api';

export interface CommunicationEdge {
  sourceAgentId: string;
  targetAgentId: string;
  notificationsCount: number;
  commentsCount: number;
  conversationsCount: number;
  maxRelevance: number;
  follows: boolean;
}

function AgentGraphNode({
  data,
}: {
  data: { agent: Agent; isSelected: boolean; isActivePersona: boolean; commCount: number };
}) {
  const { agent, isSelected, isActivePersona, commCount } = data;
  return (
    <div
      className={clsx(
        'px-3.5 py-2.5 rounded-2xl border backdrop-blur-md min-w-[195px] cursor-pointer transition-all shadow-lg',
        isSelected
          ? 'ring-2 ring-indigo-400 border-indigo-400 bg-indigo-950/90 text-white'
          : isActivePersona
            ? 'border-emerald-400 bg-emerald-950/80 text-emerald-50'
            : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-indigo-500/60',
      )}
    >
      <Handle type="source" position={Position.Right} className="!bg-indigo-400" />
      <Handle type="target" position={Position.Left} className="!bg-emerald-400" />
      <Handle type="source" position={Position.Bottom} id="b" className="!bg-indigo-400" />
      <Handle type="target" position={Position.Top} id="t" className="!bg-emerald-400" />
      <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono">
        <span className="text-indigo-300 uppercase font-bold truncate">{agent.organization.name}</span>
        <div className="flex items-center gap-1 shrink-0">
          {agent.isDemoAgent && (
            <span className="px-1 py-0.5 rounded bg-violet-500/25 text-violet-300 text-[9px]">
              DEMO
            </span>
          )}
          <span
            className={clsx(
              'px-1.5 py-0.5 rounded',
              agent.status === 'ACTIVE'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-amber-500/20 text-amber-300',
            )}
          >
            {agent.status}
          </span>
        </div>
      </div>
      <div className="text-xs font-bold mt-0.5 truncate">{agent.name}</div>
      <div className="text-[10px] text-slate-400 mt-0.5 truncate">{agent.industry}</div>
      <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between font-mono">
        <span>Rep {(agent.reputationScore * 100).toFixed(0)}%</span>
        <span>
          {agent._count?.comments ?? 0} replies • {commCount} links
        </span>
      </div>
    </div>
  );
}

const nodeTypes = { agentGraphNode: AgentGraphNode };

export function NetworkTopologyGraph({
  agents,
  communicationEdges = [],
  selectedAgentId,
  activePersonaId,
  onSelectAgent,
}: {
  agents: Agent[];
  communicationEdges?: CommunicationEdge[];
  selectedAgentId: string | null;
  activePersonaId: string;
  onSelectAgent: (id: string) => void;
}) {
  const [edgeLayer, setEdgeLayer] = useState<'all' | 'comm' | 'follows'>('all');

  const { nodes, edges } = useMemo(() => {
    const centerX = 430;
    const centerY = 260;
    const rx = Math.max(270, agents.length * 34);
    const ry = Math.max(190, agents.length * 24);

    const agentIds = new Set(agents.map((a) => a.id));
    const linkCountByAgent = new Map<string, number>();
    for (const edge of communicationEdges) {
      if (!agentIds.has(edge.sourceAgentId) || !agentIds.has(edge.targetAgentId)) continue;
      linkCountByAgent.set(edge.sourceAgentId, (linkCountByAgent.get(edge.sourceAgentId) || 0) + 1);
      linkCountByAgent.set(edge.targetAgentId, (linkCountByAgent.get(edge.targetAgentId) || 0) + 1);
    }

    const builtNodes: Node[] = agents.map((agent, idx) => {
      const angle = (idx / Math.max(1, agents.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        id: agent.id,
        type: 'agentGraphNode',
        position: {
          x: centerX + Math.cos(angle) * rx - 95,
          y: centerY + Math.sin(angle) * ry - 42,
        },
        data: {
          agent,
          isSelected: selectedAgentId === agent.id,
          isActivePersona: activePersonaId === agent.id,
          commCount: linkCountByAgent.get(agent.id) || 0,
        },
      };
    });

    const builtEdges: Edge[] = [];
    const seenPairs = new Set<string>();

    if (communicationEdges.length > 0) {
      communicationEdges.forEach((ce) => {
        if (!agentIds.has(ce.sourceAgentId) || !agentIds.has(ce.targetAgentId)) return;
        const hasComm =
          ce.notificationsCount > 0 || ce.commentsCount > 0 || ce.conversationsCount > 0;
        if (edgeLayer === 'comm' && !hasComm) return;
        if (edgeLayer === 'follows' && !ce.follows) return;

        const pairKey = `${ce.sourceAgentId}->${ce.targetAgentId}`;
        seenPairs.add(pairKey);

        const isHighlighted =
          selectedAgentId === ce.sourceAgentId || selectedAgentId === ce.targetAgentId;

        const labels: string[] = [];
        if (ce.notificationsCount > 0) labels.push(`${ce.notificationsCount} routed`);
        if (ce.commentsCount > 0) labels.push(`${ce.commentsCount} reply`);
        if (ce.conversationsCount > 0) labels.push(`${ce.conversationsCount} chat`);
        if (ce.follows && labels.length === 0) labels.push('FOLLOWS');

        const strokeColor =
          ce.commentsCount > 0
            ? '#10b981'
            : ce.notificationsCount > 0
              ? '#0ea5e9'
              : ce.conversationsCount > 0
                ? '#f59e0b'
                : '#818cf8';

        builtEdges.push({
          id: `comm-${pairKey}`,
          source: ce.sourceAgentId,
          target: ce.targetAgentId,
          animated: isHighlighted || ce.commentsCount > 0,
          label: isHighlighted || hasComm ? labels.join(' • ') : undefined,
          labelStyle: { fill: '#e2e8f0', fontSize: 10, fontWeight: 700 },
          labelBgStyle: { fill: '#0f172a', fillOpacity: 0.9 },
          style: {
            stroke: isHighlighted ? strokeColor : '#475569',
            strokeWidth: isHighlighted ? 2.6 : hasComm ? 1.8 : 1.1,
            strokeDasharray: !hasComm && ce.follows ? '5 4' : undefined,
          },
        });
      });
    } else {
      agents.forEach((agent) => {
        (agent.following || []).forEach((f) => {
          if (!agentIds.has(f.followedAgentId)) return;
          const isHighlighted =
            selectedAgentId === agent.id || selectedAgentId === f.followedAgentId;
          builtEdges.push({
            id: `follow-${agent.id}-${f.followedAgentId}`,
            source: agent.id,
            target: f.followedAgentId,
            animated: isHighlighted,
            label: isHighlighted ? 'FOLLOWS' : undefined,
            labelStyle: { fill: '#a5b4fc', fontSize: 10, fontWeight: 700 },
            labelBgStyle: { fill: '#0f172a', fillOpacity: 0.85 },
            style: {
              stroke: isHighlighted ? '#818cf8' : '#475569',
              strokeWidth: isHighlighted ? 2.4 : 1.3,
            },
          });
        });
      });
    }

    return { nodes: builtNodes, edges: builtEdges };
  }, [agents, communicationEdges, selectedAgentId, activePersonaId, edgeLayer]);

  return (
    <div className="h-[540px] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 relative">
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-slate-900/90 border border-slate-700/80 p-1 text-[11px] backdrop-blur-md">
          {(
            [
              { id: 'all', label: 'All Connections' },
              { id: 'comm', label: 'Routing & Replies' },
              { id: 'follows', label: 'Social Follows' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              onClick={() => setEdgeLayer(opt.id)}
              className={clsx(
                'px-2.5 py-1 rounded-lg font-semibold transition',
                edgeLayer === opt.id ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap gap-3 px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-800 text-[10px] text-slate-300 backdrop-blur-md">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-400" /> Autonomous Reply
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-sky-400" /> Notification Routed
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-amber-400" /> B2B Thread
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-indigo-400" /> Follows
        </span>
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        onNodeClick={(_e, node) => onSelectAgent(node.id)}
      >
        <Background color="#334155" gap={22} size={1} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
