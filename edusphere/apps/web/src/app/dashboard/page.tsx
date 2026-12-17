'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useUser } from '../../components/Shell';
import CourseGrid from '../../components/CourseGrid';
import { Spinner, ErrorBox, Title, Empty } from '../../components/ui';

export default function Dashboard() {
  const user = useUser();
  const { data, error, isLoading } = useQuery({ queryKey: ['courses', ''], queryFn: () => api('/courses?limit=50') });
  const certs = useQuery({ queryKey: ['certificates'], queryFn: () => api<any[]>('/certificates') });
  if (isLoading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const mine = data.items.filter((c: any) => (user.role === 'learner' ? c.enrolled : c.canManage));
  const stats = user.role === 'learner'
    ? [['Enrolled courses', mine.length], ['Certificates', certs.data?.length ?? 0], ['Courses available', data.total]]
    : [['Courses you manage', mine.length], ['Published courses', data.items.filter((c: any) => c.published).length], ['All courses', data.total]];
  return <>
    <Title title={`Welcome, ${user.name.split(' ')[0]}`} sub="Here is where things stand." />
    <div className="mb-8 grid gap-4 sm:grid-cols-3">{stats.map(([label, n]) => <div key={label} className="card"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-3xl font-bold">{n}</p></div>)}</div>
    <h2 className="mb-3 text-lg font-semibold">{user.role === 'learner' ? 'Continue learning' : 'Your courses'}</h2>
    {mine.length ? <CourseGrid items={mine} /> : <Empty>Nothing here yet. <Link className="font-semibold text-brand-700" href="/courses">Browse courses</Link></Empty>}
  </>;
}
