// js/data/upkeepShare.js — 30 Nov 2026 v1
// Taking turns (Hearth): a job that goes round between people, a week each
// (bins, the stairs). Whose turn it is comes from the date alone, so every
// phone agrees without anyone keeping a rota. Weeks start on Monday.

const EPOCH = Date.UTC(2024, 0, 1); // a Monday

/** Weeks since 1 Jan 2024 for a 'YYYY-MM-DD'. Pure. */
export function weekIndex(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) - EPOCH) / (7 * 86400000));
}

/** Whose turn a job is this week (member id), or null. Pure. */
export function whoseTurn(job, todayIso, offsetWeeks = 0) {
  const ids = (job && job.turn_member_ids) || [];
  if (!ids.length) return null;
  const n = ids.length;
  return ids[(((weekIndex(todayIso) + offsetWeeks) % n) + n) % n];
}

/**
 * Jobs as Today should see them: a job that takes turns is this week's
 * person's. Others are left alone. Pure.
 */
export function withTurns(jobs = [], todayIso) {
  return jobs.map((j) => (j && j.turn_member_ids && j.turn_member_ids.length ? { ...j, assignee_member_id: whoseTurn(j, todayIso) } : j));
}
