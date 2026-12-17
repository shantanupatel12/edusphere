// Calls the FastAPI service when configured. The local implementations are identical fallbacks,
// so grading and reports keep working if Python is down.
export interface Question { id: string; text: string; options: string[]; answer: number }

async function call<T>(path: string, payload: unknown): Promise<T | null> {
  const base = process.env.PY_SERVICE_URL;
  if (!base) return null;
  try {
    const r = await fetch(base + path, { method: 'POST', body: JSON.stringify(payload), signal: AbortSignal.timeout(4000),
      headers: { 'content-type': 'application/json', 'x-service-key': process.env.PY_SERVICE_KEY ?? '' } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; }
}
export const gradeLocal = (questions: Question[], answers: Record<string, number>) =>
  Math.floor((questions.filter((x) => answers[x.id] === x.answer).length * 100) / questions.length);

export async function grade(questions: Question[], answers: Record<string, number>) {
  const r = await call<{ score: number }>('/grade', { key: questions.map((x) => ({ id: x.id, answer: x.answer })), answers });
  return r ? r.score : gradeLocal(questions, answers);
}
export interface LearnerStat { id: string; percent: number; failed_attempts: number; days_inactive: number }
export const riskLocal = (s: LearnerStat) => [
  ...(s.days_inactive >= 7 && s.percent < 100 ? ['Inactive for 7+ days'] : []),
  ...(s.failed_attempts >= 2 ? ['Failed the assessment twice or more'] : []),
  ...(s.days_inactive >= 3 && s.percent < 25 ? ['Barely started'] : []),
];
export async function atRisk(stats: LearnerStat[]): Promise<Record<string, string[]>> {
  const r = await call<{ flags: Record<string, string[]> }>('/analytics/at-risk', { learners: stats });
  return r ? r.flags : Object.fromEntries(stats.map((s) => [s.id, riskLocal(s)]));
}
