'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Spinner, ErrorBox, Title } from '../../components/ui';

function Assessment() {
  const id = useSearchParams().get('id') ?? '';
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [key, setKey] = useState(() => crypto.randomUUID());
  const paper = useQuery({ queryKey: ['paper', id], queryFn: () => api(`/assessments/${id}`), gcTime: 0 });
  // The same key is reused if the request is retried, so one attempt is never counted twice.
  const submit = useMutation({ mutationFn: () => api(`/assessments/${id}/attempts`, { versionId: paper.data.versionId, answers }, { headers: { 'idempotency-key': key } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['course'] }) });
  if (paper.isLoading) return <Spinner />;
  if (paper.error) return <ErrorBox error={paper.error} />;
  const p = paper.data, r = submit.data;
  const back = <Link className="btn-soft" href={`/course?id=${p.courseId}`}>Back to course</Link>;
  if (r) return <div className="card mx-auto max-w-lg text-center">
    <p className="text-5xl font-bold">{r.score}%</p>
    <p className={`mt-2 text-lg font-semibold ${r.passed ? 'text-emerald-600' : 'text-rose-600'}`}>{r.passed ? 'You passed' : 'Not passed yet'}</p>
    <p className="mb-5 mt-1 text-sm text-slate-500">Attempt {r.number}. Pass mark {p.passMark}%.</p>
    <div className="flex justify-center gap-2">{back}{!r.passed && <button className="btn" onClick={() => { submit.reset(); setAnswers({}); setKey(crypto.randomUUID()); }}>Try again</button>}</div>
  </div>;
  return <form className="mx-auto max-w-2xl" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
    <Title title={p.title} sub={`Pass mark ${p.passMark}%. Answer every question.`}>{back}</Title>
    {p.questions.map((x: any, i: number) => <fieldset key={x.id} className="card mb-3">
      <legend className="sr-only">Question {i + 1}</legend>
      <p className="mb-3 font-semibold">{i + 1}. {x.text}</p>
      {x.options.map((o: string, n: number) => <label key={n} className={`mb-2 flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${answers[x.id] === n ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
        <input type="radio" name={x.id} required checked={answers[x.id] === n} onChange={() => setAnswers({ ...answers, [x.id]: n })} />{o}</label>)}
    </fieldset>)}
    <ErrorBox error={submit.error} />
    <button className="btn w-full" disabled={submit.isPending}>{submit.isPending ? 'Submitting…' : 'Submit answers'}</button>
  </form>;
}
export default function Page() { return <Suspense fallback={<Spinner />}><Assessment /></Suspense>; }
