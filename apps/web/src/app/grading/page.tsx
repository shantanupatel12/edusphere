'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Spinner, ErrorBox, Title, Empty } from '../../components/ui';

export default function Grading() {
  const qc = useQueryClient();
  const { data, error, isLoading } = useQuery({ queryKey: ['grading'], queryFn: () => api<any[]>('/grading') });
  const grade = useMutation({ mutationFn: (v: { id: string; score: number; feedback: string }) => api(`/submissions/${v.id}/grade`, { score: v.score, feedback: v.feedback }), onSuccess: () => qc.invalidateQueries() });
  return <>
    <Title title="Grading" sub="Every grade change is recorded in an append-only history." />
    <ErrorBox error={error ?? grade.error} />
    {isLoading ? <Spinner /> : !data?.length ? <Empty>No submissions to grade.</Empty> : data.map((s) => <div key={s.id} className="card mb-3">
      <div className="flex flex-wrap justify-between gap-2"><b>{s.learner} · {s.assignment}</b><span className={`chip capitalize ${s.status === 'graded' ? '!bg-emerald-100 !text-emerald-700' : '!bg-amber-100 !text-amber-800'}`}>{s.status}</span></div>
      <p className="text-xs text-slate-400">{s.course}</p>
      <p className="my-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm">{s.content}</p>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); grade.mutate({ id: s.id, score: Number(f.get('score')), feedback: String(f.get('feedback')) }); }}>
        <input className="field !w-28" name="score" type="number" min={0} max={100} required defaultValue={s.score ?? ''} placeholder="Score" aria-label="Score out of 100" />
        <input className="field !w-auto flex-1" name="feedback" defaultValue={s.feedback ?? ''} placeholder="Feedback" aria-label="Feedback" />
        <button className="btn" disabled={grade.isPending}>{s.status === 'graded' ? 'Update grade' : 'Save grade'}</button>
      </form>
    </div>)}
  </>;
}
