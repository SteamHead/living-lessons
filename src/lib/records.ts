/*
  records.ts — what each class has done, stored on this device.

  D21 puts class ACTIVITY in Cloudflare D1. This is the bridge until that
  exists: the same facts (class id, hexagon id, badges as taught) in the
  browser's localStorage, plus a backup file. Everything else in the app talks
  to records only through this file, so moving to D1 means rewriting this file.

  Holds no names, notes or photos on purpose (D3, D6): there is no field a
  child's name could be typed into.

  The chart is computed from lessons every time and never stored (D21).
  Experience and depth stay two separate numbers (D8).
*/

export interface Grant { id: string; level: number }

export interface LessonRecord {
	id: string;
	classId: string;
	hexId: string;
	/** Local calendar date, YYYY-MM-DD. Absent on the built-in sample lessons. */
	date?: string;
	session?: number;
	/** Badges as taught (D17), and only the ones the teacher confirmed. */
	badges: Grant[];
}

export interface Records {
	version: 1;
	lessons: LessonRecord[];
	/** Hexagon ids queued up for a class, in order. */
	plans: Record<string, string[]>;
	/** How many sessions the class journal shows; default 16 (D21). */
	sessions: Record<string, number>;
}

export const DEFAULT_SESSIONS = 16;
export const empty = (): Records => ({ version: 1, lessons: [], plans: {}, sessions: {} });

// --- pure operations (tested in tests/records.test.ts) ----------------------

export interface ChartEntry { experience: number; depth: number }

export function chart(records: Records, classId: string): Record<string, ChartEntry> {
	const out: Record<string, ChartEntry> = {};
	for (const lesson of records.lessons) {
		if (lesson.classId !== classId) continue;
		for (const badge of lesson.badges) {
			const e = (out[badge.id] ??= { experience: 0, depth: 0 });
			e.experience += 1;
			e.depth = Math.max(e.depth, badge.level);
		}
	}
	return out;
}

/** Adds the lesson, or replaces it if this id was already saved. */
export function saveLesson(records: Records, lesson: LessonRecord): Records {
	const at = records.lessons.findIndex(l => l.id === lesson.id);
	const lessons = [...records.lessons];
	if (at >= 0) lessons[at] = lesson;
	else lessons.push(lesson);
	// Teaching something that was planned takes it off the plan.
	const plan = [...(records.plans[lesson.classId] ?? [])];
	const planned = at < 0 ? plan.indexOf(lesson.hexId) : -1;
	if (planned >= 0) plan.splice(planned, 1);
	return { ...records, lessons, plans: { ...records.plans, [lesson.classId]: plan } };
}

export const removeLesson = (records: Records, id: string): Records =>
	({ ...records, lessons: records.lessons.filter(l => l.id !== id) });

/**
 * Reads a backup file, or throws. A backup is outside input, so every field is
 * checked and anything unrecognised is refused, not guessed at.
 */
export function parse(text: string): Records {
	const bad = () => new Error('This is not a Living Lessons backup file.');
	let raw: any;
	try { raw = JSON.parse(text); } catch { throw bad(); }
	if (raw?.version !== 1 || !Array.isArray(raw.lessons)) throw bad();
	const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,80}$/i.test(v);
	const lessons = raw.lessons.map((l: any): LessonRecord => {
		if (!isId(l?.id) || !isId(l.classId) || !isId(l.hexId) || !Array.isArray(l.badges)) throw bad();
		const badges = l.badges.map((b: any): Grant => {
			if (!isId(b?.id) || !Number.isInteger(b.level) || b.level < 1 || b.level > 5) throw bad();
			return { id: b.id, level: b.level };
		});
		const out: LessonRecord = { id: l.id, classId: l.classId, hexId: l.hexId, badges };
		if (typeof l.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.date)) out.date = l.date;
		if (Number.isInteger(l.session)) out.session = l.session;
		return out;
	});
	const plans: Records['plans'] = {};
	for (const [k, v] of Object.entries(raw.plans ?? {})) {
		if (isId(k) && Array.isArray(v)) plans[k] = v.filter(isId);
	}
	const sessions: Records['sessions'] = {};
	for (const [k, v] of Object.entries(raw.sessions ?? {})) {
		if (isId(k) && Number.isInteger(v) && (v as number) > 0 && (v as number) <= 200) sessions[k] = v as number;
	}
	return { version: 1, lessons, plans, sessions };
}

/**
 * Combines a backup with what is already here. Lessons match on id, so loading
 * the same file twice changes nothing, and two machines can be merged. Nothing
 * on this device is ever dropped or overwritten by a load.
 */
export function merge(here: Records, incoming: Records): { records: Records; added: number } {
	const have = new Set(here.lessons.map(l => l.id));
	const fresh = incoming.lessons.filter(l => !have.has(l.id));
	const lessons = [...here.lessons, ...fresh]
		.map((l, i) => ({ l, i }))
		.sort((a, b) => (a.l.date ?? '').localeCompare(b.l.date ?? '') || a.i - b.i)
		.map(x => x.l);
	return {
		added: fresh.length,
		records: {
			version: 1, lessons,
			plans: { ...incoming.plans, ...here.plans },
			sessions: { ...incoming.sessions, ...here.sessions },
		},
	};
}

/** Today where the classroom is — not UTC, which is already tomorrow by a California afternoon. */
export function localDate(d = new Date()): string {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// --- this device ------------------------------------------------------------

const KEY = 'll.records.v1';

/** Throws if stored data is unreadable, so a caller never saves over it. */
export function load(): Records {
	const text = localStorage.getItem(KEY);
	return text ? parse(text) : empty();
}

/** Throws if the browser refuses (storage full or blocked) — callers must say so on screen. */
export function store(records: Records) {
	localStorage.setItem(KEY, JSON.stringify(records));
}
