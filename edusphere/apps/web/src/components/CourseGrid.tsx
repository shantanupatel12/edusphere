'use client';
import Link from 'next/link';
import { cover } from './ui';
export default function CourseGrid({ items }: { items: any[] }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((c) =>
    <Link key={c.id} href={`/course?id=${c.id}`} className="card group overflow-hidden !p-0 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className={`h-24 bg-gradient-to-br ${cover(c.title)}`} />
      <div className="p-4">
        <div className="mb-2 flex gap-2"><span className="chip">{c.level}</span>{c.enrolled && <span className="chip !bg-emerald-100 !text-emerald-700">Enrolled</span>}{!c.published && <span className="chip !bg-amber-100 !text-amber-800">Draft</span>}</div>
        <h2 className="font-semibold group-hover:text-brand-700">{c.title}</h2>
        <p className="mt-1 line-clamp-2 text-sm text-slate-500">{c.description}</p>
        <p className="mt-3 text-xs text-slate-400">{c.lessons} lessons · {c.instructor}</p>
      </div>
    </Link>)}</div>;
}
