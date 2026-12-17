'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Spinner, ErrorBox, Title, Empty } from '../../components/ui';

export default function Certificates() {
  const { data, error, isLoading } = useQuery({ queryKey: ['certificates'], queryFn: () => api<any[]>('/certificates') });
  return <>
    <Title title="Certificates" sub="Issued by the server only after every requirement is met." />
    {isLoading ? <Spinner /> : error ? <ErrorBox error={error} /> : !data!.length ? <Empty>Finish a course to earn your first certificate.</Empty> :
      data!.map((c) => <div key={c.code} className="mx-auto mb-4 max-w-2xl rounded-3xl border-8 border-double border-brand-100 bg-white p-10 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-brand-600">Certificate of completion</p>
        <p className="mt-6 text-3xl font-bold">{c.name}</p><p className="mt-2 text-slate-500">has completed</p>
        <p className="mt-2 text-xl font-semibold">{c.title}</p>
        <p className="mt-6 text-sm text-slate-400">{new Date(c.issued_at).toLocaleDateString()} · {c.code}</p>
        <button className="btn-soft mt-4 print:hidden" onClick={() => print()}>Print or save as PDF</button>
      </div>)}
  </>;
}
