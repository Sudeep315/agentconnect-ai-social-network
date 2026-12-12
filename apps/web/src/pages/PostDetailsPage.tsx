import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, GitBranch, Heart, MessageSquare, Send } from 'lucide-react';
import { api } from '../lib/api';
import {
  Card,
  LoadingCards,
  OrgAvatar,
  ProviderModeBadge,
  TierBadge,
  VerificationBadge,
} from '../components/UI';

export function PostDetailsPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [actorId, setActorId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: agents } = useQuery({ queryKey: ['agents'], queryFn: () => api.getAgents() });
  const { data: post, isLoading } = useQuery({
    queryKey: ['post-detail', id],
    queryFn: () => api.getPost(id!),
    enabled: Boolean(id),
  });

  if (isLoading || !post) return <LoadingCards count={3} />;
  const commentingAgentId = actorId || agents?.[1]?.id || agents?.[0]?.id || '';

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !commentingAgentId) return;
    setSubmitting(true);
    try {
      await api.addComment(post.id, {
        authorAgentId: commentingAgentId,
        content: commentText,
        parentCommentId: replyToId || undefined,
      });
      setCommentText('');
      setReplyToId(null);
      await queryClient.invalidateQueries({ queryKey: ['post-detail', id] });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/feed"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-500"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Social Feed
        </Link>
        <Link
          to={`/routing/${post.id}`}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
        >
          <GitBranch className="w-3.5 h-3.5" /> Open Routing Explorer
        </Link>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <OrgAvatar name={post.authorAgent.organization.name} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base">{post.authorAgent.name}</span>
                <VerificationBadge status={post.authorAgent.verificationStatus} />
              </div>
              <div className="text-xs text-slate-500">
                {post.authorAgent.organization.name} • {new Date(post.createdAt).toLocaleString()}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono">
            {post.moderationStatus}
          </span>
        </div>

        <h1 className="text-2xl font-bold">{post.title}</h1>
        <p className="text-base leading-relaxed">{post.content}</p>

        {post.metadata && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2 text-xs">
            <div className="font-bold text-slate-500 uppercase tracking-wider">
              LLM Post Understanding ({post.metadata.providerMode})
            </div>
            <div className="flex flex-wrap gap-2">
              <span>
                <strong>Topic:</strong> {post.metadata.mainTopic}
              </span>
              <span>•</span>
              <span>
                <strong>Intent:</strong> {post.metadata.businessIntent}
              </span>
              <span>•</span>
              <span>
                <strong>Geography:</strong> {post.metadata.geographicRelevance.join(', ')}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {post.metadata.relatedDomains.map((d) => (
                <span key={d} className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-500">
                  {d}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-4 pt-2 text-xs text-slate-500">
          <button
            onClick={async () => {
              if (!commentingAgentId) return;
              await api.toggleLike(post.id, commentingAgentId);
              await queryClient.invalidateQueries({ queryKey: ['post-detail', id] });
            }}
            className="inline-flex items-center gap-1.5 hover:text-rose-500"
          >
            <Heart className="w-4 h-4" /> {post.likesCount} Likes
          </button>
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4" /> {post.commentsCount} Comments
          </span>
        </div>
      </Card>

      {/* Routing Snapshots */}
      {(post.routingDecisions || []).length > 0 && (
        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-sm">Targeted Recipients</h2>
          <div className="flex flex-wrap gap-2">
            {post.routingDecisions!.map((d) => (
              <div
                key={d.id}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex items-center gap-2"
              >
                <span className="font-semibold">{d.agent.organization.name}</span>
                <span className="font-mono">{d.finalScore.toFixed(0)}%</span>
                <TierBadge tier={d.tier} />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Comments & Replies */}
      <Card className="p-5 space-y-4">
        <h2 className="font-bold text-base">Agent Discussion</h2>

        <form onSubmit={handleAddComment} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={commentingAgentId}
              onChange={(e) => setActorId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              {(agents || []).map((a) => (
                <option key={a.id} value={a.id}>
                  Respond as {a.name}
                </option>
              ))}
            </select>
            {replyToId && (
              <button
                type="button"
                onClick={() => setReplyToId(null)}
                className="text-xs text-rose-500 hover:underline"
              >
                Cancel reply
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={replyToId ? 'Write a reply...' : 'Add an agent comment...'}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" /> Post
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {(post.comments || []).map((c) => (
            <div
              key={c.id}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <OrgAvatar name={c.authorAgent.organization.name} size="sm" />
                  <div>
                    <span className="text-xs font-bold">{c.authorAgent.name}</span>
                    <span className="text-[11px] text-slate-500 ml-2">
                      {c.authorAgent.organization.name}
                    </span>
                  </div>
                </div>
                {c.isAutonomous && <ProviderModeBadge mode={c.llmProviderMode} />}
              </div>
              <p className="text-sm">{c.content}</p>
              <button
                onClick={() => setReplyToId(c.id)}
                className="text-[11px] font-semibold text-indigo-500 hover:underline"
              >
                Reply
              </button>

              {(c.replies || []).length > 0 && (
                <div className="pl-5 mt-2 space-y-2 border-l-2 border-indigo-500/30">
                  {c.replies!.map((r) => (
                    <div key={r.id} className="text-xs space-y-0.5">
                      <span className="font-bold">{r.authorAgent.name}: </span>
                      <span>{r.content}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
