/* The Class Page's behaviour: chart, journal, lesson picker, backup copies. */
import { $, el, freshLesson, html, pageData, setCurrentClass } from './dom';
import { DEFAULT_SESSIONS, chart, load, localDate, merge, parse, removeLesson, saveLesson, store, type Records } from '../lib/records';
import { DEMO_RECORDS } from '../data/demo';
import { gradesIn } from '../lib/lesson';
import type { Skill } from '../lib/catalog';

interface Hexagon { id: string; title: string; grades: string[]; sessions: number; time: string; badges: { id: string; level: number }[]; print: boolean }
const { classId, grade, demo, skills, hexagons } = pageData<{ classId: string; grade: string; demo: boolean; skills: Skill[]; hexagons: Hexagon[] }>();
const skill = new Map(skills.map(s => [s.id, s]));
const hexagon = new Map(hexagons.map(h => [h.id, h]));
const LEVELS = ['Introductory', 'Early', 'Preparatory', 'Intermediate', 'Advanced'];
setCurrentClass(classId);

const note = (text: string) => { $('backup-note').textContent = text; };
let records: Records;
try {
	records = load();
	if (demo && !records.sessions[classId] && !records.lessons.some(l => l.classId === classId)) {
		records = merge(records, DEMO_RECORDS).records;
		records.sessions[classId] = DEFAULT_SESSIONS;
		store(records);
	}
} catch {
	// Never draw an empty chart over records we could not read.
	document.querySelector('main')!.replaceChildren(el('p', { class: 'trouble' },
		'This browser could not open the saved records. Nothing has been erased. Turn off private browsing, or open this page in the browser you used before.'));
	throw new Error('Living Lessons: stored records are unreadable');
}

function commit(next: Records): boolean {
	try { store(next); } catch { note('Not saved: this browser refused to store it.'); return false; }
	records = next;
	draw();
	return true;
}

// --- chart ------------------------------------------------------------------
function draw() {
	const now = chart(records, classId);
	document.querySelectorAll<HTMLButtonElement>('.badge').forEach(b => {
		const s = skill.get(b.dataset.skill!)!, got = now[s.id];
		b.classList.toggle('got', !!got);
		b.replaceChildren(
			el('span', { class: 'name' }, s.name),
			el('span', { class: 'pips' }, ...LEVELS.map((_, i) => el('i', { class: got && i < got.depth ? 'on' : '' }))),
			...(got ? [el('b', { class: 'times' }, `×${got.experience}`)] : []));
		b.setAttribute('aria-label', got ? `${s.name}: level ${got.depth} of 5, practiced ${got.experience} times` : `${s.name}: not yet`);
		b.onclick = () => openCard(s, got?.depth ?? 0);
	});
	document.querySelectorAll<HTMLElement>('.wing').forEach(w => {
		const n = w.querySelectorAll('.got').length;
		const btn = document.querySelector<HTMLButtonElement>(`.wing-btn[data-wing="${w.dataset.wingPanel}"]`)!;
		const open = btn.getAttribute('aria-expanded') === 'true';
		btn.querySelector('span')!.textContent = n ? `${n} so far` : 'none yet';
		btn.onclick = () => { btn.setAttribute('aria-expanded', String(!open)); draw(); };
		// Closed wings still show what the class has earned; opening shows the rest.
		w.classList.toggle('open', open);
		w.hidden = !open && !n;
	});
	drawJournal();
}
function openCard(s: Skill, depth: number) {
	$('card-h').textContent = s.name;
	$('card-sum').textContent = s.summary;
	$('card-levels').replaceChildren(...LEVELS.map((name, i) => {
		const li = el('li', { class: i < depth ? 'on' : '' }, el('b', {}, name), html('span', s.levels[i + 1] ?? 'We start this one at a higher level.'));
		return li;
	}));
	$<HTMLDialogElement>('card').showModal();
}

// --- journal ----------------------------------------------------------------
const pretty = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
function teach(id: string) { freshLesson(id); location.href = `../../teach/${id}/`; }

const whenOf = (l: Records['lessons'][number]) =>
	[l.date && `Taught ${pretty(l.date)}`, l.session && `session ${l.session}`].filter(Boolean).join(', ') || 'Taught';

/** What a lesson in the journal was: its badges in words, and the way back to its slides. */
function openLesson(title: string, id: string, when: string, badges: { id: string; level: number }[]) {
	const h = hexagon.get(id);
	$('lesson-h').textContent = title;
	$('lesson-when').textContent = when;
	$('lesson-badges').replaceChildren(...badges.map(b => {
		const s = skill.get(b.id);
		return el('li', { class: 'on' }, el('b', {}, `${s?.name ?? b.id}, level ${b.level}`), html('span', s?.levels[b.level] ?? ''));
	}), ...(badges.length ? [] : [el('li', {}, 'No badges yet.')]));
	$('lesson-links').replaceChildren(...(h ? [
		el('button', { type: 'button', class: 'primary', onclick: () => teach(id) }, 'Show the slides'),
		el('a', { class: 'button', href: `/hexagons/${id}/` }, 'Lesson details'),
		...(h.print ? [el('a', { class: 'button', href: `/print/${id}/` }, 'Print the handouts')] : []),
	] : []), el('button', {}, 'Close'));
	$<HTMLDialogElement>('lesson').showModal();
}

function drawJournal() {
	const done = records.lessons.filter(l => l.classId === classId);
	const plan = records.plans[classId] ?? [];
	const total = Math.max(records.sessions[classId] ?? DEFAULT_SESSIONS, done.length + plan.length);
	$('count').textContent = `${total} sessions`;
	$<HTMLButtonElement>('fewer').disabled = total <= done.length + plan.length || total <= 1;
	const setTotal = (n: number) => commit({ ...records, sessions: { ...records.sessions, [classId]: n } });
	$('fewer').onclick = () => setTotal(total - 1);
	$('more').onclick = () => setTotal(total + 1);

	const titled = (id: string, open: () => void) => el('h3', {}, el('button', { class: 'open', onclick: open }, titleOf(id)));
	const titleOf = (id: string) => hexagon.get(id)?.title ?? 'A lesson no longer in the library';
	const rows: HTMLElement[] = done.map(l => el('li', { class: 'done' },
		el('div', {},
			titled(l.hexId, () => openLesson(titleOf(l.hexId), l.hexId, whenOf(l), l.badges)),
			el('p', {}, [l.date && pretty(l.date), l.session && `session ${l.session}`,
				l.badges.map(b => `${skill.get(b.id)?.name ?? b.id} L${b.level}`).join(', ') || 'no badges yet'].filter(Boolean).join(' · '))),
		el('button', { class: 'quiet', onclick: () => {
			if (!commit(removeLesson(records, l.id))) return;
			$('undo').replaceChildren(`Removed “${titleOf(l.hexId)}”. `, el('button', { onclick: () => {
				const back = saveLesson(records, l);
				back.plans = records.plans;
				if (commit(merge(back, back).records)) $('undo').replaceChildren();
			} }, 'Put it back'));
		} }, 'Remove')));
	const setPlan = (next: string[]) => commit({ ...records, plans: { ...records.plans, [classId]: next } });
	plan.forEach((id, i) => rows.push(el('li', { class: 'planned' },
		el('div', {}, titled(id, () => openLesson(titleOf(id), id, 'Not taught yet. Badges to aim for:', hexagon.get(id)?.badges ?? [])), el('p', {}, i === 0 ? 'Up next' : 'Planned')),
		el('button', { class: i === 0 ? 'primary' : '', disabled: !hexagon.has(id), onclick: () => teach(id) }, 'Teach'),
		el('button', { class: 'quiet', onclick: () => setPlan(plan.filter((_, j) => j !== i)) }, 'Unplan'))));
	for (let i = rows.length; i < total; i++) {
		rows.push(el('li', { class: 'blank' }, el('button', { onclick: openPicker }, 'Choose a lesson')));
	}
	$('journal').replaceChildren(...rows);
}

// --- lesson picker ----------------------------------------------------------
const fits = $<HTMLInputElement>('fits');
const grades = gradesIn(grade);
fits.onchange = drawPicks;
function openPicker() { drawPicks(); $<HTMLDialogElement>('picker').showModal(); }
function drawPicks() {
	const taught = new Set(records.lessons.filter(l => l.classId === classId).map(l => l.hexId));
	const list = hexagons.filter(h => !fits.checked || h.grades.some(g => grades.includes(g)));
	$('picks').replaceChildren(...list.map(h => el('li', {},
		el('div', {}, el('h3', {}, h.title), el('p', {}, [
			h.badges.map(b => `${skill.get(b.id)?.name ?? b.id} L${b.level}`).join(', '),
			h.sessions > 1 ? `${h.sessions} sessions` : h.time, taught.has(h.id) && 'taught before'].filter(Boolean).join(' · '))),
		el('button', { type: 'button', onclick: () => {
			if (commit({ ...records, plans: { ...records.plans, [classId]: [...(records.plans[classId] ?? []), h.id] } })) $<HTMLDialogElement>('picker').close();
		} }, 'Plan'),
		el('button', { type: 'button', class: 'primary', onclick: () => teach(h.id) }, 'Teach now'))));
	if (!list.length) $('picks').replaceChildren(el('li', {}, `No lessons are marked for grade ${grade} yet.`));
}

// --- backup copies ----------------------------------------------------------
$('save-copy').onclick = () => {
	const url = URL.createObjectURL(new Blob([JSON.stringify(records, null, 1)], { type: 'application/json' }));
	el('a', { href: url, download: `living-lessons-${localDate()}.json` }).click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
	note('Copy sent to your downloads. It covers every class on this computer.');
};
$<HTMLInputElement>('load-copy').onchange = async e => {
	const input = e.target as HTMLInputElement, file = input.files?.[0];
	if (!file) return;
	try {
		const { records: next, added } = merge(records, parse(await file.text()));
		if (commit(next)) note(added ? `Added ${added} lesson${added === 1 ? '' : 's'}.` : 'Everything in that copy was already here.');
	} catch (err) { note((err as Error).message); }
	input.value = '';
};
if (demo) $('reset').onclick = () => {
	const kept = { ...records, lessons: records.lessons.filter(l => l.classId !== classId), plans: { ...records.plans }, sessions: { ...records.sessions, [classId]: DEFAULT_SESSIONS } };
	delete kept.plans[classId];
	if (commit(merge(kept, DEMO_RECORDS).records)) note('The sample class is back to how it started.');
};

draw();
