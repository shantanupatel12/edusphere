'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, restore, signOut, type User } from '../lib/api';
import { Spinner } from './ui';
import Assistant from './Assistant';

const Ctx = createContext<{ user: User | null; setUser: (u: User | null) => void }>({ user: null, setUser: () => {} });
export const useUser = () => useContext(Ctx).user!;
export const useSession = () => useContext(Ctx);

const NAV: [string, string, User['role'][]][] = [
  ['/dashboard', 'Dashboard', ['learner', 'instructor', 'author', 'assessor', 'admin']],
  ['/courses', 'Courses', ['learner', 'instructor', 'author', 'assessor', 'admin']],
  ['/certificates', 'Certificates', ['learner']],
  ['/studio', 'Course studio', ['instructor', 'author', 'admin']],
  ['/grading', 'Grading', ['instructor', 'assessor', 'admin']],
  ['/reports', 'Reports', ['instructor', 'admin']],
];

function Bell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data = [] } = useQuery({ queryKey: ['notifications'], queryFn: () => api<any[]>('/notifications'), refetchInterval: 20000 });
  const unread = data.filter((n) => !n.read_at).length;
  return (
    <div className="relative">
      <button className="btn-soft !px-3" aria-expanded={open} onClick={async () => { setOpen(!open); if (!open && unread) { await api('/notifications/read', {}); qc.invalidateQueries({ queryKey: ['notifications'] }); } }}>
        Alerts{unread > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-xs text-white">{unread}</span>}
      </button>
      {open && <ul className="card absolute right-0 z-20 mt-2 w-72 space-y-2 !p-3 text-sm">
        {data.length ? data.map((n) => <li key={n.id} className="border-b border-slate-100 pb-2 last:border-0">{n.message}</li>) : <li className="text-slate-500">No notifications yet</li>}
      </ul>}
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const path = usePathname().replace(/\/$/, '') || '/';
  const router = useRouter();
  const qc = useQueryClient();
  useEffect(() => { restore().then((u) => { setUser(u); setReady(true); }); }, []);
  useEffect(() => { if (ready && !user && path !== '/') router.replace('/'); if (ready && user && path === '/') router.replace('/dashboard'); }, [ready, user, path, router]);

  if (!ready || (!user && path !== '/') || (user && path === '/')) return <Spinner />;
  if (!user) return <Ctx.Provider value={{ user, setUser }}>{children}</Ctx.Provider>;
  return (
    <Ctx.Provider value={{ user, setUser }}>
      <div className="md:flex">
        <aside className="bg-ink p-4 text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
          <Link href="/dashboard" className="mb-4 flex items-center gap-2 text-lg font-bold md:mb-8">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-fuchsia-500">E</span>EduSphere
          </Link>
          <nav className="flex gap-1 overflow-x-auto md:flex-col">
            {NAV.filter((n) => n[2].includes(user.role)).map(([href, label]) =>
              <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}
                className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium ${path === href ? 'bg-white/15' : 'text-slate-300 hover:bg-white/10'}`}>{label}</Link>)}
          </nav>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="flex items-center justify-end gap-3 px-4 py-3 md:px-8">
            <Bell />
            <div className="text-right text-sm leading-tight"><div className="font-semibold">{user.name}</div><div className="capitalize text-slate-500">{user.role}</div></div>
            <button className="btn-soft" onClick={async () => { await signOut(); qc.clear(); setUser(null); router.replace('/'); }}>Sign out</button>
          </header>
          <main className="mx-auto max-w-6xl px-4 pb-28 md:px-8">{children}</main>
        </div>
      </div>
      <Assistant />
    </Ctx.Provider>
  );
}
export default function Shell({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }));
  return <QueryClientProvider client={qc}><Frame>{children}</Frame></QueryClientProvider>;
}
