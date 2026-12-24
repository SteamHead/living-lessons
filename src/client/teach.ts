/* The Stage Rail's behaviour: slides, timer, teacher notes, lesson close. */
import { $, currentClass, el, html, keepLessonState, lessonState, pageData } from './dom';
import { load, localDate, newId, saveLesson, store, type Grant } from '../lib/records';
import type { Skill } from '../lib/catalog';

interface Data {
	hex: { id: string; title: string; badges: Grant[]; evidence: string[]; sessions: number; touched: string[] };
	minutes: number;
	skills: Skill[];
	classes: { id: string; name: string }[];
}
const { hex, minutes, skills, classes } = pageData<Data>();
const skill = new Map(skills.map(s => [s.id, s]));
const klass = classes.find(c => c.id === currentClass());

// A reload mid-lesson (or a bumped power button) must not lose the class's place.
interface Award extends Grant { from: number; shown: boolean }
const state: { at: number; session: number; awards: Award[]; lessonId: string; saved: boolean } =
	lessonState(hex.id) ?? {
		at: 0, session: 1, lessonId: newId(), saved: false,
		awards: hex.badges.map((b, from) => ({ ...b, from, shown: false })),
	};
const keep = () => keepLessonState(hex.id, state);

if (klass) {
	$<HTMLAnchorElement>('exit').href = `/class/${klass.id}/`;
	$('exit-name').textContent = klass.name;
}

// --- slides -----------------------------------------------------------------
const all = [...document.querySelectorAll<HTMLElement>('.slide')];
const stops = [...document.querySelectorAll<HTMLButtonElement>('.stop')];
const notesPanel = $('notes');
const inSession = () => all.filter(s => !s.dataset.session || Number(s.dataset.session) === state.session);

function show(at: number) {
	const slides = inSession();
	state.at = Math.max(0, Math.min(slides.length - 1, at));
	const now = slides[state.at];
	all.forEach(s => { s.hidden = s !== now; });
	$('stage').scrollTop = 0;
	const phaseAt = stops.findIndex(s => s.dataset.phase === now.dataset.phase);
	stops.forEach((stop, i) => {
		const mine = slides.filter(s => s.dataset.phase === stop.dataset.phase);
		stop.disabled = !mine.length;
		stop.classList.toggle('done', i < phaseAt);
		stop.toggleAttribute('aria-current', i === phaseAt);
		stop.querySelector('.dots')!.replaceChildren(
			...(i === phaseAt && mine.length > 1 ? mine.map(s => el('i', { class: s === now ? 'on' : '' })) : []));
	});
	$<HTMLButtonElement>('prev').disabled = state.at === 0;
	$<HTMLButtonElement>('next').disabled = state.at === slides.length - 1;
	document.body.classList.toggle('has-bigclock', now.classList.contains('build'));
	drawNotes();
	keep();
}
const step = (by: number) => show(state.at + by);
const toPhase = (name: string) => show(inSession().findIndex(s => s.dataset.phase === name));

$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
stops.forEach(s => { s.onclick = () => toPhase(s.dataset.phase!); });

const sessionTabs = [...document.querySelectorAll<HTMLButtonElement>('#sessions button')];
const drawSessions = () => sessionTabs.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === state.session)));
sessionTabs.forEach(b => { b.onclick = () => {
	const n = Number(b.dataset.n);
	if (n === state.session) return;
	// Another session is another lesson in the journal, with its own badges.
	Object.assign(state, { session: n, lessonId: newId(), saved: false });
	state.awards.forEach(a => { a.shown = false; });
	drawSessions(); drawClose(); show(0);
}; });

document.querySelectorAll<HTMLElement>('[data-tabs]').forEach(tabs => {
	const slide = tabs.closest('.slide')!;
	tabs.querySelectorAll<HTMLButtonElement>('button').forEach(b => { b.onclick = () => {
		tabs.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
		slide.querySelectorAll<HTMLElement>('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== b.dataset.tab; });
		drawNotes();
	}; });
});

// Arrow keys and presentation clickers (which send PageUp / PageDown).
document.addEventListener('keydown', e => {
	if ($<HTMLDialogElement>('swap').open || e.ctrlKey || e.metaKey || e.altKey) return;
	const onButton = (e.target as HTMLElement).closest?.('button, a');
	if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !onButton)) { e.preventDefault(); step(1); }
	else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
	else if (e.key === 'n' || e.key === 'N') toggleNotes();
	else if (e.key === 'f' || e.key === 'F') fullScreen();
	else if (e.key === 'Escape' && !notesPanel.hidden) toggleNotes();
});

async function fullScreen() {
	try { await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); }
	catch { /* the browser said no; the lesson works without it */ }
}
$('full-btn').onclick = fullScreen;

// --- teacher notes ----------------------------------------------------------
function drawNotes() {
	const now = all.find(s => !s.hidden)!;
	const parts: Node[] = [];
	now.querySelectorAll<HTMLTemplateElement>(':scope > template.notes').forEach(t => parts.push(t.content.cloneNode(true)));
	now.querySelectorAll<HTMLTemplateElement>('[data-panel]:not([hidden]) template').forEach(t =>
		parts.push(el('h3', {}, t.dataset.notes!), t.content.cloneNode(true)));
	if (now.classList.contains('close')) state.awards.forEach(a => {
		parts.push(el('h3', {}, `${skill.get(a.id)!.name}, level ${a.level}`), html('p', lookFor(a)));
	});
	if (!parts.length) parts.push(el('p', {}, 'No notes for this slide.'));
	notesPanel.replaceChildren(...parts);
}
function toggleNotes() {
	notesPanel.hidden = !notesPanel.hidden;
	$('notes-btn').setAttribute('aria-expanded', String(!notesPanel.hidden));
}
$('notes-btn').onclick = toggleNotes;

// --- timer ------------------------------------------------------------------
// Counts to a clock time rather than counting ticks, so a sleeping laptop or a
// busy browser cannot make a ten-minute build last twelve.
let left = minutes * 60, endsAt = 0, ticking = 0;
const running = () => endsAt > 0;
function paint() {
	if (running()) left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
	const text = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
	document.querySelectorAll('#clock, .bigtime').forEach(o => { o.textContent = text; });
	document.querySelectorAll('#t-go, .t-go').forEach(b => { b.textContent = running() ? 'Pause' : 'Start'; });
	document.body.classList.toggle('last-minute', left <= 60);
	if (running() && left === 0) { pause(); chime(); }
}
function pause() { endsAt = 0; clearInterval(ticking); paint(); }
function toggleTimer() {
	audio ??= new AudioContext();
	if (running()) return pause();
	if (left === 0) left = minutes * 60;
	endsAt = Date.now() + left * 1000;
	ticking = window.setInterval(paint, 250);
	paint();
}
let audio: AudioContext | undefined;
function chime() {
	if (!audio) return;
	[523, 659, 784].forEach((hz, i) => {
		const t = audio!.currentTime + i * 0.35, tone = audio!.createOscillator(), vol = audio!.createGain();
		tone.frequency.value = hz;
		vol.gain.setValueAtTime(0.25, t);
		vol.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
		tone.connect(vol).connect(audio!.destination);
		tone.start(t); tone.stop(t + 0.9);
	});
}
document.querySelectorAll<HTMLButtonElement>('#t-go, .t-go').forEach(b => { b.onclick = toggleTimer; });
$('t-more').onclick = () => { if (running()) endsAt += 60_000; else left += 60; paint(); };
$('t-reset').onclick = () => { left = minutes * 60; pause(); };

// --- lesson close: the teacher decides, badge by badge (D16, D17) -----------
/** A swapped badge shows its own rubric line, never the original's look-fors. */
function lookFor(a: Award): string {
	const planned = hex.badges[a.from];
	return a.id === planned.id && a.level === planned.level ? hex.evidence[a.from] : skill.get(a.id)!.levels[a.level] ?? '';
}
function drawClose() {
	$('awards').replaceChildren(...state.awards.map((a, i) => {
		const s = skill.get(a.id)!;
		const yes = el('button', { class: 'yes', onclick: () => { a.shown = !a.shown; state.saved = false; drawClose(); keep(); } }, a.shown ? '✓ We showed it' : 'Did we show it?');
		yes.setAttribute('aria-pressed', String(a.shown));
		return el('li', { class: `award ${s.domain}${a.shown ? ' shown' : ''}` },
			el('span', { class: 'hex' }, `L${a.level}`),
			el('div', {}, el('h3', {}, s.name), html('p', lookFor(a))),
			yes,
			el('button', { class: 'quiet', onclick: () => openSwap(i) }, 'Swap'));
	}));
	const n = state.awards.filter(a => a.shown).length;
	const save = $<HTMLButtonElement>('save');
	save.hidden = !klass;
	save.disabled = state.saved;
	save.textContent = state.saved ? 'Saved' : n ? `Save lesson with ${n} badge${n > 1 ? 's' : ''}` : 'Save lesson, no badges yet';
	if (!klass) $('save-note').replaceChildren('Practice run: nothing is saved. ', el('a', { href: '/' }, 'Pick a class first'), ' to keep a record.');
	else if (state.saved) $('save-note').replaceChildren(el('a', { href: `/class/${klass.id}/` }, 'See our chart →'));
	else $('save-note').textContent = '';
	if (all.find(s => !s.hidden)?.classList.contains('close')) drawNotes();
}
$('save').onclick = () => {
	if (!klass) return;
	try {
		store(saveLesson(load(), {
			id: state.lessonId, classId: klass.id, hexId: hex.id, date: localDate(),
			...(hex.sessions > 1 ? { session: state.session } : {}),
			badges: state.awards.filter(a => a.shown).map(({ id, level }) => ({ id, level })),
		}));
		state.saved = true;
		keep(); drawClose();
	} catch {
		$('save-note').textContent = 'Not saved: this browser refused to store it. Write the badges down, then check that private browsing is off.';
	}
};

// --- badge swap -------------------------------------------------------------
const swap = $<HTMLDialogElement>('swap');
let slot = 0, pick: Grant = { ...hex.badges[0] };
function openSwap(i: number) {
	slot = i; pick = { id: state.awards[i].id, level: state.awards[i].level };
	drawSwap(); swap.returnValue = ''; swap.showModal();
}
function drawSwap() {
	const button = (s: Skill) => {
		const b = el('button', { type: 'button', onclick: () => {
			const levels = Object.keys(s.levels).map(Number);
			pick = { id: s.id, level: levels.includes(pick.level) ? pick.level : levels[0] };
			drawSwap();
		} }, s.name);
		b.setAttribute('aria-pressed', String(s.id === pick.id));
		return b;
	};
	const suggested = [...new Set([...hex.badges.map(b => b.id), ...hex.touched])].flatMap(id => skill.get(id) ?? []);
	const groups: [string, Skill[]][] = [['Suggested for this lesson', suggested]];
	for (const s of skills) {
		const g = groups.find(([name]) => name === s.group);
		if (g) g[1].push(s); else groups.push([s.group, [s]]);
	}
	const top = $('swap-skills').scrollTop;
	$('swap-skills').replaceChildren(...groups.map(([name, list]) => el('section', {}, el('h3', {}, name), el('div', { class: 'tabs' }, ...list.map(button)))));
	$('swap-skills').scrollTop = top;
	const s = skill.get(pick.id)!;
	$('swap-levels').replaceChildren(...[1, 2, 3, 4, 5].map(level => {
		const b = el('button', { type: 'button', disabled: !s.levels[level], onclick: () => { pick = { ...pick, level }; drawSwap(); } }, `Level ${level}`);
		b.setAttribute('aria-pressed', String(level === pick.level));
		return b;
	}));
	$('swap-line').innerHTML = s.levels[pick.level] ?? '';
}
swap.addEventListener('close', () => {
	if (swap.returnValue !== 'use') return;
	Object.assign(state.awards[slot], pick, { shown: false });
	state.saved = false;
	drawClose(); keep();
});

drawSessions(); drawClose(); paint(); show(state.at);
