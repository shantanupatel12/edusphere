'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, signIn } from '../lib/api';
import { useSession } from '../components/Shell';
import { ErrorBox } from '../components/ui';

const ROLES = [['learner', 'Take courses and earn certificates'], ['instructor', 'Build courses, grade, see reports'], ['author', 'Create course content'], ['assessor', 'Grade assignments'], ['admin', 'Reports and audit across the academy']] as const;

export default function Login() {
  const { setUser } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => api('/auth/config') });
  const go = async (path: string, body: unknown) => {
    setBusy(true); setError(null);
    try { setUser(await signIn(path, body)); } catch (e) { setError(e); }
    setBusy(false);
  };
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col justify-center bg-gradient-to-br from-ink via-brand-700 to-fuchsia-700 p-8 text-white lg:p-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-100">EduSphere</p>
        <h1 className="mt-4 text-4xl font-bold leading-tight lg:text-5xl">Learn step by step. Prove what you know.</h1>
        <p className="mt-4 max-w-md text-brand-100">Courses that unlock in order, assessments with fair attempt limits, graded assignments and verifiable certificates.</p>
      </section>
      <section className="mx-auto w-full max-w-md self-center p-6">
        <h2 className="text-2xl font-bold">{mode === 'login' ? 'Sign in' : 'Create a learner account'}</h2>
        <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); go(`/auth/${mode}`, Object.fromEntries(new FormData(e.currentTarget))); }}>
          {mode === 'register' && <label className="block text-sm font-medium">Name<input className="field mt-1" name="name" required minLength={2} /></label>}
          <label className="block text-sm font-medium">Email<input className="field mt-1" name="email" type="email" required /></label>
          <label className="block text-sm font-medium">Password<input className="field mt-1" name="password" type="password" required minLength={mode === 'register' ? 10 : 1} /></label>
          <button className="btn w-full" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Register'}</button>
        </form>
        <button className="mt-3 text-sm font-semibold text-brand-700" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}</button>
        <ErrorBox error={error} />
        {config?.demo && <div className="mt-6">
          <p className="mb-2 text-sm font-semibold text-slate-500">One-click demo accounts</p>
          <div className="space-y-2">{ROLES.map(([role, about]) =>
            <button key={role} disabled={busy} onClick={() => go('/auth/demo', { role })} className="card flex w-full items-center justify-between !p-3 text-left hover:border-brand-500">
              <span><b className="capitalize">{role}</b><span className="block text-xs text-slate-500">{about}</span></span><span aria-hidden className="text-brand-600">→</span>
            </button>)}</div>
        </div>}
      </section>
    </main>
  );
}
