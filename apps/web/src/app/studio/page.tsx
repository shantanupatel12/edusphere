'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { ErrorBox, Title } from '../../components/ui';

export default function Studio() {
  const qc = useQueryClient();
  const [notice, setNotice] = useState('');
  const { data } = useQuery({ queryKey: ['courses', ''], queryFn: () => api('/courses?limit=50') });
  const mine = data?.items.filter((c: any) => c.canManage) ?? [];
  const save = useMutation({
    mutationFn: (v: { path: string; body: unknown; method?: string }) => api(v.path, v.body, { method: v.method ?? 'POST' }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const submit = (make: (f: Record<string, string>) => { path: string; body: unknown; method?: string }, done: string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setNotice('');
    const form = e.currentTarget;
    save.mutate(make(Object.fromEntries(new FormData(form)) as Record<string, string>), { onSuccess: () => { form.reset(); setNotice(done); } });
  };
  const pick = <label className="block text-sm font-medium">Course<select name="course" required className="field mt-1">{mine.map((c: any) => <option key={c.id} value={c.id}>{c.title}{c.published ? '' : ' (draft)'}</option>)}</select></label>;
  return <>
    <Title title="Course studio" sub="Create a course, add lessons and a quiz, then publish it from the course page." />
    <ErrorBox error={save.error} />
    {notice && <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}
    <div className="grid gap-4 lg:grid-cols-3">
      <form className="card h-fit space-y-3" onSubmit={submit((f) => ({ path: '/courses', body: f }), 'Course created. Now add lessons.')}>
        <h2 className="font-semibold">1. New course</h2>
        <input className="field" name="title" placeholder="Title" required minLength={3} aria-label="Course title" />
        <textarea className="field" name="description" placeholder="Description" required minLength={10} rows={3} aria-label="Description" />
        <select className="field" name="level" aria-label="Level"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>
        <button className="btn w-full">Create course</button>
      </form>
      <form className="card h-fit space-y-3" onSubmit={submit(({ course, videoUrl, minutes, ...f }) => ({ path: `/courses/${course}/lessons`, body: { ...f, minutes: Number(minutes), ...(videoUrl ? { videoUrl } : {}) } }), 'Lesson added.')}>
        <h2 className="font-semibold">2. Add a lesson</h2>{pick}
        <input className="field" name="topic" placeholder="Topic name" required minLength={2} aria-label="Topic" />
        <input className="field" name="title" placeholder="Lesson title" required minLength={2} aria-label="Lesson title" />
        <textarea className="field" name="content" placeholder="Lesson text" required minLength={10} rows={4} aria-label="Lesson text" />
        <input className="field" name="videoUrl" type="url" placeholder="Video link (https, optional)" aria-label="Video link" />
        <input className="field" name="minutes" type="number" min={1} max={600} defaultValue={5} aria-label="Minutes" />
        <button className="btn w-full" disabled={!mine.length}>Add lesson</button>
      </form>
      <form className="card h-fit space-y-3" onSubmit={submit((f) => ({ path: `/courses/${f.course}/assessment`, method: 'PUT', body: { title: f.title, passMark: Number(f.passMark), maxAttempts: Number(f.maxAttempts),
        questions: [{ text: f.question, options: f.options!.split('\n').map((s) => s.trim()).filter(Boolean), answer: Number(f.answer) - 1 }] } }), 'Quiz saved as a new version.')}>
        <h2 className="font-semibold">3. Quiz</h2>{pick}
        <input className="field" name="title" placeholder="Quiz title" required minLength={3} aria-label="Quiz title" />
        <div className="flex gap-2"><input className="field" name="passMark" type="number" min={1} max={100} defaultValue={60} aria-label="Pass mark" /><input className="field" name="maxAttempts" type="number" min={1} max={20} defaultValue={3} aria-label="Attempts" /></div>
        <input className="field" name="question" placeholder="Question" required minLength={3} aria-label="Question" />
        <textarea className="field" name="options" placeholder="Options, one per line" required rows={4} aria-label="Options" />
        <input className="field" name="answer" type="number" min={1} max={6} placeholder="Correct option number" required aria-label="Correct option number" />
        <button className="btn w-full" disabled={!mine.length}>Save quiz</button>
      </form>
    </div>
    <div className="mt-5 flex flex-wrap gap-2">{mine.map((c: any) => <Link key={c.id} className="btn-soft" href={`/course?id=${c.id}`}>Open {c.title}</Link>)}</div>
  </>;
}
