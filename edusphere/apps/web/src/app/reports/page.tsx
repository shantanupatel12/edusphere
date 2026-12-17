'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Spinner, ErrorBox, Title, Progress } from '../../components/ui';

export default function Reports() {
  const { data, error, isLoading } = useQuery({ queryKey: ['reports'], queryFn: () => api('/reports') });
  if (isLoading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  return <>
    <Title title="Learning reports" sub="At-risk flags follow fixed, visible rules." />
    <div className="mb-6 grid gap-4 sm:grid-cols-3">{data.courses.map((c: any) => <div key={c.id} className="card">
      <p className="font-semibold">{c.title}</p><p className="my-2 text-sm text-slate-500">{c.enrolled} enrolled · {c.completed} completed</p>
      <Progress value={c.enrolled ? Math.round((c.completed * 100) / c.enrolled) : 0} /></div>)}</div>
    <div className="card overflow-x-auto !p-0"><table className="w-full min-w-[36rem] text-left text-sm">
      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Learner', 'Course', 'Progress', 'Needs attention'].map((x) => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead>
      <tbody>{data.learners.map((l: any) => <tr key={l.id} className="border-t border-slate-100"><td className="px-4 py-3 font-medium">{l.name}</td><td className="px-4 py-3">{l.course}</td><td className="px-4 py-3">{l.percent}%</td>
        <td className="px-4 py-3">{l.flags.length ? l.flags.map((f: string) => <span key={f} className="chip mr-1 !bg-rose-100 !text-rose-700">{f}</span>) : <span className="text-slate-400">On track</span>}</td></tr>)}</tbody>
    </table></div>
  </>;
}
