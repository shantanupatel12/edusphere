'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useUser } from '../../components/Shell';
import { Spinner, ErrorBox, Title, Progress } from '../../components/ui';

function Course() {
  const id = useSearchParams().get('id') ?? '';
  const user = useUser();
  const qc = useQueryClient();
  const [picked, setPicked] = useState('');
  const course = useQuery({ queryKey: ['course', id], queryFn: () => api(`/courses/${id}`) });
  const c = course.data;
  const plan: any[] = c?.progress.plan ?? [];
  const current = plan.find((l) => l.id === picked) ?? plan.find((l) => l.unlocked && !l.done) ?? plan.find((l) => l.unlocked) ?? (c?.canManage ? plan[0] : undefined);
  const lesson = useQuery({ queryKey: ['lesson', current?.id], queryFn: () => api(`/lessons/${current.id}`), enabled: Boolean(current && (current.unlocked || c?.canManage)) });
  const refresh = () => qc.invalidateQueries();
  const act = useMutation({ mutationFn: ({ path, body }: { path: string; body?: unknown }) => api(path, body ?? {}), onSuccess: refresh });
  if (course.isLoading) return <Spinner />;
  if (course.error) return <ErrorBox error={course.error} />;
  const learner = user.role === 'learner';
  return <>
    <Title title={c.title} sub={c.description}>
      {learner && !c.enrolled && <button className="btn" disabled={act.isPending} onClick={() => act.mutate({ path: `/courses/${id}/enroll` })}>Enroll now</button>}
      {c.canManage && !c.published && <button className="btn" onClick={() => act.mutate({ path: `/courses/${id}/publish` })}>Publish course</button>}
    </Title>
    <ErrorBox error={act.error} />
    {c.certificate && <div className="mb-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 p-4 font-semibold text-white">Course complete. Certificate {c.certificate.code} <Link href="/certificates" className="underline">View</Link></div>}
    {c.enrolled && <div className="card mb-4"><div className="mb-2 flex justify-between text-sm"><span>{c.progress.done} of {c.progress.total} lessons</span><b>{c.progress.percent}%</b></div><Progress value={c.progress.percent} /></div>}
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <ol className="card space-y-1 !p-3">{plan.map((l, i) => {
        const open = l.unlocked || c.canManage;
        return <li key={l.id}>
          {l.topic !== plan[i - 1]?.topic && <p className="px-2 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-slate-400">{l.topic}</p>}
          <button disabled={!open} onClick={() => setPicked(l.id)} aria-current={current?.id === l.id} className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm disabled:text-slate-400 ${current?.id === l.id ? 'bg-brand-50 font-semibold text-brand-700' : 'hover:bg-slate-50'}`}>
            <span className={`grid size-5 shrink-0 place-items-center rounded-full text-xs ${l.done ? 'bg-emerald-500 text-white' : 'border border-slate-300'}`}>{l.done ? '✓' : open ? i + 1 : '🔒'}</span>{l.title}
          </button></li>;
      })}{!plan.length && <li className="p-2 text-sm text-slate-500">No lessons yet.</li>}</ol>
      <div className="space-y-4">
        <article className="card min-h-52">
          {!current ? <p className="text-slate-500">{learner ? 'Enroll to unlock the first lesson.' : 'Select a lesson.'}</p> : lesson.isLoading ? <Spinner /> : lesson.error ? <ErrorBox error={lesson.error} /> : <>
            <h2 className="text-xl font-bold">{lesson.data?.title}</h2><p className="mt-1 text-xs text-slate-400">{lesson.data?.minutes} minute read</p>
            {lesson.data?.video_url && <video className="mt-4 w-full rounded-xl" controls src={lesson.data.video_url} />}
            <p className="mt-4 whitespace-pre-wrap leading-7 text-slate-700">{lesson.data?.content}</p>
            {learner && !current.done && <button className="btn mt-6" disabled={act.isPending} onClick={() => act.mutate({ path: `/lessons/${current.id}/complete` }, { onSuccess: () => setPicked('') })}>Mark complete and continue</button>}
          </>}
        </article>
        {c.enrolled && c.assessment && <div className="card">
          <h3 className="font-semibold">{c.assessment.title}</h3>
          <p className="mt-1 text-sm text-slate-500">Pass mark {c.assessment.pass_mark}% · {c.assessment.used}/{c.assessment.max_attempts} attempts used{c.assessment.best != null && ` · best ${c.assessment.best}%`}</p>
          {c.assessment.passed ? <p className="mt-3 text-sm font-semibold text-emerald-700">Passed</p>
            : c.progress.percent < 100 ? <p className="mt-3 text-sm text-amber-700">Finish all lessons to unlock the assessment.</p>
            : c.assessment.used >= c.assessment.max_attempts ? <p className="mt-3 text-sm text-rose-700">No attempts left.</p>
            : <Link className="btn mt-3" href={`/assessment?id=${c.assessment.id}`}>Start assessment</Link>}
        </div>}
        {c.enrolled && c.assignments.map((a: any) => <div key={a.id} className="card">
          <div className="flex justify-between gap-3"><h3 className="font-semibold">{a.title}</h3><span className="chip h-fit capitalize">{a.status ?? 'not submitted'}</span></div>
          <p className="mt-1 text-sm text-slate-500">{a.instructions}</p>
          {a.status === 'graded' ? <p className="mt-3 text-sm"><b>{a.score}/100</b> {a.feedback}</p> :
            <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); act.mutate({ path: `/assignments/${a.id}/submissions`, body: Object.fromEntries(new FormData(e.currentTarget)) }); }}>
              <textarea className="field" name="content" rows={4} required minLength={10} defaultValue={a.content ?? ''} aria-label={`Answer for ${a.title}`} />
              <button className="btn-soft">{a.status ? 'Update submission' : 'Submit assignment'}</button>
            </form>}
        </div>)}
      </div>
    </div>
  </>;
}
export default function Page() { return <Suspense fallback={<Spinner />}><Course /></Suspense>; }
