'use client';
export const Spinner = () => <div role="status" className="py-16 text-center text-sm text-slate-500">Loading…</div>;
export const ErrorBox = ({ error }: { error: unknown }) =>
  error ? <div role="alert" className="my-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{(error as Error).message}</div> : null;
export const Empty = ({ children }: { children: React.ReactNode }) => <div className="card text-center text-sm text-slate-500">{children}</div>;
export const Progress = ({ value }: { value: number }) => (
  <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
    <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-fuchsia-500 transition-all" style={{ width: `${value}%` }} />
  </div>
);
export const Title = ({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-bold tracking-tight">{title}</h1>{sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}</div>{children}
  </div>
);
const COVERS = ['from-indigo-500 to-violet-500', 'from-sky-500 to-emerald-500', 'from-amber-500 to-rose-500', 'from-fuchsia-500 to-indigo-600'];
export const cover = (s: string) => COVERS[[...s].reduce((n, c) => n + c.charCodeAt(0), 0) % COVERS.length];
