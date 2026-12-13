import React from 'react';
import { CheckCircle2, AlertTriangle, ShieldAlert, Cpu } from 'lucide-react';
import { clsx } from 'clsx';

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        'rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-slate-900/90 shadow-sm',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function TierBadge({ tier }: { tier: string }) {
  const styles: Record<string, string> = {
    HIGHLY_RELEVANT:
      'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    RELEVANT: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
    POTENTIALLY_RELEVANT:
      'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
    BELOW_THRESHOLD:
      'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30',
    EXCLUDED: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border',
        styles[tier] || styles.BELOW_THRESHOLD,
      )}
    >
      {tier.replace(/_/g, ' ')}
    </span>
  );
}

export function VerificationBadge({ status }: { status: string }) {
  if (status === 'VERIFIED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
        <CheckCircle2 className="w-3 h-3" /> Verified
      </span>
    );
  }
  if (status === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
        <ShieldAlert className="w-3 h-3" /> Suspended
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
      <AlertTriangle className="w-3 h-3" /> {status}
    </span>
  );
}

export function ProviderModeBadge({ mode }: { mode?: string }) {
  const isReal = mode === 'OPENAI_COMPATIBLE';
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-medium border',
        isReal
          ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
          : 'bg-violet-500/10 text-violet-500 dark:text-violet-300 border-violet-500/30',
      )}
      title={
        isReal
          ? 'Executed using configured OpenAI-compatible model'
          : 'Explicitly labeled deterministic/contextual local mock provider (no external API key required)'
      }
    >
      <Cpu className="w-3 h-3" />
      {mode || 'MOCK_LOCAL'}
    </span>
  );
}

export function ScoreBar({
  label,
  value,
  weight,
  contribution,
  color = 'bg-indigo-500',
}: {
  label: string;
  value: number;
  weight?: string;
  contribution?: number;
  color?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600 dark:text-slate-400 font-medium">
          {label} {weight && <span className="opacity-60">({weight})</span>}
        </span>
        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
          {value.toFixed(1)}%
          {typeof contribution === 'number' && (
            <span className="text-[10px] text-indigo-500 ml-1.5">+{contribution.toFixed(1)}pt</span>
          )}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all duration-500', color)}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );
}

export function OrgAvatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const colors = [
    'from-indigo-500 to-violet-600',
    'from-emerald-500 to-teal-600',
    'from-sky-500 to-blue-600',
    'from-amber-500 to-orange-600',
    'from-rose-500 to-pink-600',
    'from-fuchsia-500 to-purple-600',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const gradient = colors[Math.abs(hash) % colors.length];

  const sizeClass =
    size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-12 h-12 text-base' : 'w-10 h-10 text-sm';

  return (
    <div
      className={clsx(
        'rounded-xl bg-gradient-to-br text-white font-bold flex items-center justify-center shrink-0 shadow-sm',
        gradient,
        sizeClass,
      )}
    >
      {initials || 'AI'}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
      {action}
    </div>
  );
}

export function LoadingCards({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-32 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse"
        />
      ))}
    </div>
  );
}
