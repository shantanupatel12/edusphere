'use client';
import { useRef, useState } from 'react';
import { api } from '../lib/api';

interface Msg { q: string; a?: string; id?: string; sources?: { title: string }[]; provider?: string; rated?: number }
export default function Assistant() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [log, setLog] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const update = (i: number, patch: Partial<Msg>) => setLog((l) => l.map((m, n) => (n === i ? { ...m, ...patch } : m)));
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim(); if (q.length < 3 || busy) return;
    const i = log.length; setLog([...log, { q }]); setText(''); setBusy(true);
    abort.current = new AbortController();
    try {
      const r = await api('/ai/ask', { question: q }, { signal: abort.current.signal });
      update(i, { a: r.answer, id: r.id, sources: r.sources, provider: r.provider });
    } catch (err) { update(i, { a: (err as Error).name === 'AbortError' ? 'Cancelled.' : (err as Error).message }); }
    setBusy(false);
  }
  if (!open) return <button className="btn fixed bottom-5 right-5 shadow-lg" onClick={() => setOpen(true)}>Ask study assistant</button>;
  return (
    <section aria-label="Study assistant" className="card fixed bottom-4 right-4 z-30 flex max-h-[75vh] w-[min(92vw,24rem)] flex-col !p-0 shadow-2xl">
      <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><b>Study assistant</b><button className="text-sm text-slate-500" onClick={() => setOpen(false)}>Close</button></header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
        {!log.length && <p className="text-slate-500">Ask about your unlocked lessons, for example “What does a 404 status mean?”</p>}
        {log.map((m, i) => <div key={i} className="space-y-2">
          <p className="ml-8 rounded-2xl bg-brand-600 px-3 py-2 text-white">{m.q}</p>
          <div className="mr-4 rounded-2xl bg-slate-100 px-3 py-2">{m.a ?? 'Searching your lessons…'}
            {!!m.sources?.length && <p className="mt-2 text-xs text-slate-500">Sources: {m.sources.map((s) => s.title).join(', ')}</p>}
            {m.id && <p className="mt-2 flex gap-3 text-xs text-slate-500">{m.provider === 'offline-mock' ? 'Offline demo answer' : 'AI generated, please verify'}
              {m.rated ? <span>Thanks for the feedback</span> : <>{[1, -1].map((v) => <button key={v} className="font-semibold text-brand-700" onClick={async () => { await api(`/ai/messages/${m.id}/feedback`, { value: v }); update(i, { rated: v }); }}>{v === 1 ? 'Helpful' : 'Not helpful'}</button>)}</>}</p>}
          </div>
        </div>)}
      </div>
      <form onSubmit={ask} className="flex gap-2 border-t border-slate-100 p-3">
        <input className="field" aria-label="Your question" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Type a question" />
        {busy ? <button type="button" className="btn-soft" onClick={() => abort.current?.abort()}>Cancel</button> : <button className="btn">Ask</button>}
      </form>
    </section>
  );
}
