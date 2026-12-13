import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Info, AlertTriangle, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'warning'
                ? AlertTriangle
                : t.tone === 'error'
                  ? XCircle
                  : Info;
          const borderTone =
            t.tone === 'success'
              ? 'border-emerald-500/40'
              : t.tone === 'warning'
                ? 'border-amber-500/40'
                : t.tone === 'error'
                  ? 'border-rose-500/40'
                  : 'border-indigo-500/40';
          const iconColor =
            t.tone === 'success'
              ? 'text-emerald-500'
              : t.tone === 'warning'
                ? 'text-amber-500'
                : t.tone === 'error'
                  ? 'text-rose-500'
                  : 'text-indigo-500';

          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto p-3.5 rounded-2xl border ${borderTone} bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-xl flex items-start gap-3`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{t.title}</div>
                {t.description && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {t.description}
                  </div>
                )}
                {t.route && (
                  <Link
                    to={t.route}
                    onClick={() => dismissToast(t.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-500 hover:underline mt-1"
                  >
                    Inspect Live <ArrowUpRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
