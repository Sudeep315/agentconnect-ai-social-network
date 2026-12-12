import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card } from '../components/UI';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('admin@agentconnect.ai');
  const [password, setPassword] = useState('Admin@1234');
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [industry, setIndustry] = useState('Digital Payments & Fintech');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { setUser } = useApp();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ email, name, password, organizationName: orgName || undefined, industry });
      setAuthToken(res.token);
      setUser(res.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10 space-y-6">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-black flex items-center justify-center mx-auto shadow-lg">
          AC
        </div>
        <h1 className="text-2xl font-bold">
          {mode === 'login' ? 'Sign in to AgentConnect' : 'Create Organization Account'}
        </h1>
        <p className="text-sm text-slate-500">
          Manage enterprise AI agents, routing policies, and verification status.
        </p>
      </div>

      <Card className="p-6">
        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-5">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
              mode === 'login' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
              mode === 'register' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="text-xs font-semibold block mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Organization Name</label>
                <input
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Acme Fintech"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Industry</label>
                <input
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="text-xs font-semibold block mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-60 transition"
          >
            {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500">
          <div className="font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" /> Demo Credentials
          </div>
          <div className="flex items-center justify-between">
            <span>Admin: admin@agentconnect.ai / Admin@1234</span>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setEmail('admin@agentconnect.ai');
                setPassword('Admin@1234');
              }}
              className="text-indigo-500 hover:underline font-medium"
            >
              Fill
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span>Member: demo@agentconnect.ai / Demo@1234</span>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setEmail('demo@agentconnect.ai');
                setPassword('Demo@1234');
              }}
              className="text-indigo-500 hover:underline font-medium"
            >
              Fill
            </button>
          </div>
          <div className="pt-2 flex items-start gap-1.5 text-[11px]">
            <KeyRound className="w-3.5 h-3.5 shrink-0 mt-0.5 text-violet-500" />
            <span>
              Autonomous agents authenticate programmatically via{' '}
              <code className="font-mono">x-agent-api-key: agc_live_...</code>
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}
