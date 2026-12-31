/*
  The front page: a globe that tours every place we have taught (D38).
  It turns once as a whole, then stops at each region, zooms in until the
  places come apart, and names them. Pause, step, or drag it at any time.
*/
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import type { City, Stop } from '../lib/tour';
import { $, el, pageData } from './dom';

interface Klass { id: string; name: string; school: string; year: string; city: string }
type Point = [number, number];
interface View { at: Point; zoom: number }

/** `sample` is the public site's invented class; there, real classes are never listed. */
const { stops, classes, summary, sample } = pageData<{ stops: Stop[]; classes: Klass[]; summary: string; sample: string | null }>();
const cities = stops.flatMap(s => s.cities);
const taughtIn = new Set(cities.map(c => c.iso_n3));
const countries = (feature(world as any, (world as any).objects.countries) as any).features as any[];
const land = countries.filter(f => !taughtIn.has(f.id)), taughtLand = countries.filter(f => taughtIn.has(f.id));

const WHOLE: View = { at: [-150, 18], zoom: 1 };
const TRAVEL_MS = 1700, NAME_MS = 900, STAY_MS = 3300, FIRST_SPIN_MS = 7000, SPIN_MS = 16000;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = getComputedStyle(document.documentElement);
const colour = (name: string) => css.getPropertyValue(name).trim();
const INK = colour('--night-ink'), YELLOW = colour('--sh-yellow'), DOT = colour('--sh-accent-orange'), SEA = colour('--night'), LAND = colour('--night-land'), HERE = colour('--night-here');

const canvas = $<HTMLCanvasElement>('globe'), ctx = canvas.getContext('2d')!;
const list = $('flyout'), doors = document.getElementById('doors') as HTMLDialogElement | null;
const globe = geoOrthographic().clipAngle(90).precision(0.6), draw = geoPath(globe, ctx), lines = geoGraticule10();

let W = 0, H = 0, unit = 1;                      // canvas size in CSS px; `unit` scales type and pins
let index = -1;                                  // which stop; -1 is the whole globe
let view = WHOLE, from = WHOLE, to = WHOLE, leftAt = 0;
let named = 0, stayed = 0, last = 0, laps = 0;   // `named` runs 0..1 as the labels appear
let playing = !still;
let labels: { city: City; x: number; y: number; w: number; h: number }[] = [];   // where the names are, for taps

const radius = (zoom: number) => Math.min(W * (W > 700 ? 0.23 : 0.4), H * 0.43) * zoom;
const ease = (x: number) => x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function pin(x: number, y: number, size: number, alpha = 1) {
	const s = size * unit, top = y - s * 1.45, r = s * 0.62;
	ctx.globalAlpha = alpha;
	ctx.beginPath(); ctx.moveTo(x, y);
	ctx.bezierCurveTo(x - s * 0.2, y - s * 0.7, x - r, y - s * 0.95, x - r, top);
	ctx.arc(x, top, r, Math.PI, 0);
	ctx.bezierCurveTo(x + r, y - s * 0.95, x + s * 0.2, y - s * 0.7, x, y);
	ctx.fillStyle = YELLOW; ctx.fill(); ctx.lineWidth = 2.5 * unit; ctx.strokeStyle = INK; ctx.stroke();
	ctx.beginPath(); ctx.arc(x, top, s * 0.24, 0, 7); ctx.fillStyle = INK; ctx.fill();
	ctx.globalAlpha = 1;
}
function shape(what: any[], fill: string) {
	ctx.beginPath(); what.forEach(f => draw(f));
	ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = SEA; ctx.lineWidth = 1.3 * unit; ctx.stroke();
}

function render() {
	const cx = W * (W > 700 ? 0.65 : 0.5), cy = H * (W > 700 ? 0.48 : 0.56), r = radius(view.zoom);
	ctx.clearRect(0, 0, W, H);
	globe.translate([cx, cy]).scale(r).rotate([-view.at[0], -view.at[1]]);
	const sea = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
	sea.addColorStop(0, colour('--night-sea')); sea.addColorStop(1, SEA);
	ctx.beginPath(); draw({ type: 'Sphere' }); ctx.fillStyle = sea; ctx.fill();
	ctx.globalAlpha = 0.18; ctx.beginPath(); draw(lines); ctx.strokeStyle = HERE; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
	shape(land, LAND); shape(taughtLand, HERE);

	const here = stops[index]?.cities ?? [];
	for (const c of cities) {
		if (here.includes(c) || geoDistance([c.lng, c.lat], view.at) > 1.5) continue;
		const [x, y] = globe([c.lng, c.lat])!;
		if (index < 0) { pin(x, y, 15); continue; }
		ctx.beginPath(); ctx.arc(x, y, 7 * unit, 0, 7); ctx.fillStyle = DOT; ctx.fill(); ctx.lineWidth = 2.2 * unit; ctx.strokeStyle = INK; ctx.stroke();
	}
	labels = [];
	if (named > 0) names(here);
}

/** The places at this stop: pins, and a label for each, stacked so none overlap. */
function names(here: City[]) {
	const size = Math.max(17, 40 * unit), row = size * 1.5, pad = size * 0.38;
	ctx.font = `600 ${size}px 'Montserrat Variable', sans-serif`; ctx.textBaseline = 'middle';
	const spots = here.map(c => ({ c, at: globe([c.lng, c.lat])!, wide: ctx.measureText(c.name).width })).sort((a, b) => a.at[1] - b.at[1]);
	const left = Math.min(Math.max(...spots.map(s => s.at[0])) + 80 * unit + pad, W - Math.max(...spots.map(s => s.wide)) - pad * 2 - 8);
	const mid = spots.reduce((n, s) => n + s.at[1], 0) / spots.length - 28 * unit;
	const seen = (i: number) => clamp(named * spots.length * 1.3 - i, 0, 1);
	spots.forEach(({ c, at, wide }, i) => {
		if (!seen(i)) return;
		const y = mid + (i - (spots.length - 1) / 2) * row;
		labels.push({ city: c, x: left - pad, y: y - row / 2, w: wide + pad * 2, h: row });
		ctx.globalAlpha = seen(i);
		ctx.beginPath(); ctx.moveTo(...at); ctx.lineTo(left - pad, y); ctx.strokeStyle = INK; ctx.lineWidth = 2.6 * unit; ctx.stroke();
		ctx.beginPath(); ctx.roundRect(left - pad, y - row * 0.44, wide + pad * 2, row * 0.88, size * 0.32); ctx.fillStyle = YELLOW; ctx.fill();
		ctx.fillStyle = INK; ctx.fillText(c.name, left, y + size * 0.05);
		ctx.globalAlpha = 1;
	});
	spots.forEach(({ at }, i) => { if (seen(i)) pin(at[0], at[1], 20 * (1 + 0.35 * Math.sin(seen(i) * Math.PI)), seen(i)); });
}

// --- the tour ---------------------------------------------------------------
function go(next: number) {
	closeList();
	index = next >= stops.length || next < -1 ? (next < -1 ? stops.length - 1 : -1) : next;
	if (index < 0) laps++;
	const stop = stops[index];
	from = view; to = stop ? { at: stop.center, zoom: stop.zoom } : WHOLE;
	leftAt = performance.now(); named = 0; stayed = 0;
	$('stop-count').textContent = stop ? `Stop ${index + 1} of ${stops.length}` : 'Makers have learned here';
	$('stop-title').textContent = stop ? stop.title : summary;
	$('stop-places').replaceChildren(...(stop?.cities ?? []).map(place));
	[...$('dots').children].forEach((d, i) => d.classList.toggle('on', i <= index));
	if (still) { view = to; named = 1; render(); }
}
/** A place name in the panel. Does the same as tapping its label on the globe. */
function place(c: City) {
	const n = classes.filter(k => k.city === c.name).length;
	return el('li', {}, el('button', { onclick: () => openList(c.name) }, n ? `${c.name}: ${n} ${n === 1 ? 'class' : 'classes'}` : c.name));
}
function play(on: boolean) { playing = on; $('play').textContent = on ? 'Pause' : 'Play'; }

function frame(now: number) {
	requestAnimationFrame(frame);
	const dt = Math.min(60, now - last); last = now;
	if (still || doors?.open) return;
	const p = Math.min(1, (now - leftAt) / TRAVEL_MS);
	if (p < 1) {
		const e = ease(p), far = geoDistance(from.at, to.at);
		// Pull back on the way, so a long hop shows the world going by.
		const lift = Math.sin(e * Math.PI) * Math.max(0, Math.min(from.zoom, to.zoom) - 0.9) * Math.min(1, far);
		view = { at: geoInterpolate(from.at, to.at)(e), zoom: from.zoom + (to.zoom - from.zoom) * e - lift };
	} else {
		named = Math.min(1, named + dt / NAME_MS);
		if (index < 0 && playing) view = { at: [view.at[0] - dt * 0.022, view.at[1]], zoom: 1 };
		if (playing) stayed += dt;
	}
	render();
	if (playing && stayed > (index >= 0 ? STAY_MS : laps > 1 ? SPIN_MS : FIRST_SPIN_MS)) go(index + 1);
}

/** The place under a finger: a label first, then the nearest pin or dot in reach. */
function placeAt(e: PointerEvent): City | null {
	const box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
	const label = labels.find(l => x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h);
	if (label) return label.city;
	const here = stops[index]?.cities ?? [];
	let best: City | null = null, reach = Math.max(24, 24 * unit);
	for (const c of cities) {
		if (geoDistance([c.lng, c.lat], view.at) > 1.5) continue;
		// A pin's head sits above its point; a dot is centred on it.
		const [px, py] = globe([c.lng, c.lat])!, lift = here.includes(c) ? 29 * unit : index < 0 ? 22 * unit : 0;
		const far = Math.min(Math.hypot(px - x, py - y), Math.hypot(px - x, py - lift - y));
		if (far < reach) { best = c; reach = far; }
	}
	return best;
}
/** A place at this stop opens its card. One further off takes the globe there first, where the pins come apart. */
function tapped(c: City) {
	if (stops[index]?.cities.includes(c)) openList(c.name);
	else go(stops.findIndex(s => s.cities.includes(c)));
}

let grab: { x: number; y: number; at: Point; moved: boolean } | null = null;
canvas.addEventListener('pointerdown', e => { closeList(); grab = { x: e.clientX, y: e.clientY, at: view.at, moved: false }; canvas.setPointerCapture(e.pointerId); play(false); });
canvas.addEventListener('pointermove', e => {
	if (!grab) { canvas.classList.toggle('over', e.pointerType === 'mouse' && !!placeAt(e)); return; }
	// Fingers wobble: a few pixels is still a tap.
	if (!grab.moved && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 8) return;
	grab.moved = true;
	const turn = 57 / radius(view.zoom);
	view = to = { at: [grab.at[0] - (e.clientX - grab.x) * turn, clamp(grab.at[1] + (e.clientY - grab.y) * turn, -80, 80)], zoom: view.zoom };
	leftAt = -Infinity;
	render();
});
canvas.addEventListener('pointercancel', () => { grab = null; });
canvas.addEventListener('pointerup', e => {
	const city = grab && !grab.moved ? placeAt(e) : null;
	grab = null;
	if (city) tapped(city);
});

// --- the card for one city ---------------------------------------------
let listed = '', year: string | null = null;
function openList(city: string) { listed = city; year = null; play(false); drawList(); list.querySelector<HTMLElement>('a, button')?.focus(); }
function closeList() { list.hidden = true; }
function drawList() {
	const mine = classes.filter(c => c.city === listed && (!year || c.year === year))
		.sort((a, b) => b.year.localeCompare(a.year) || a.school.localeCompare(b.school) || a.id.localeCompare(b.id));
	const parts: HTMLElement[] = [el('h2', {}, listed)];
	if (year) parts.push(el('button', { class: 'pill', onclick: () => { year = null; drawList(); } }, `${year} ✕`));
	for (const school of new Set(mine.map(c => c.school))) {
		parts.push(el('h3', {}, school), el('ul', {}, ...mine.filter(c => c.school === school).map(c => el('li', {},
			el('a', { href: `/class/${c.id}/` }, c.name),
			...(year ? [] : [el('button', { onclick: () => { year = c.year; drawList(); } }, c.year)])))));
	}
	if (sample) parts.push(el('p', {}, 'Makers have learned here.'),
		el('a', { class: 'button main', href: sample }, 'Try the sample class'), el('a', { class: 'button', href: '/hexagons/' }, 'Lesson library'));
	else if (!mine.length) parts.push(el('p', {}, 'We’ve taught here.'));
	parts.push(el('button', { class: 'quiet', onclick: closeList }, 'Close'));
	list.replaceChildren(...parts);
	list.hidden = false;
	list.scrollTop = 0;
}

// --- controls ---------------------------------------------------------------
$('play').onclick = () => play(!playing);
$('next').onclick = () => go(index + 1);
$('prev').onclick = () => go(index - 1);
document.getElementById('choose')?.addEventListener('click', () => doors?.showModal());
document.getElementById('doors-close')?.addEventListener('click', () => doors?.close());
document.addEventListener('keydown', e => {
	if (doors?.open || (e.target as HTMLElement).closest('a, input')) return;
	if (e.key === 'ArrowRight' || e.key === 'PageDown') go(index + 1);
	else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(index - 1);
	else if (e.key === 'Escape') { if (list.hidden) go(-1); else closeList(); }
});
new ResizeObserver(() => {
	W = canvas.clientWidth; H = canvas.clientHeight;
	unit = clamp(Math.min(W / 1600, H / 800), 0.45, 1.6);
	const sharp = Math.min(2, devicePixelRatio || 1);
	canvas.width = W * sharp; canvas.height = H * sharp;
	ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
	render();
}).observe(canvas);

$('dots').append(...stops.map(() => el('i')));
play(playing);
if (still) $('play').hidden = true;
go(-1);
document.fonts.ready.then(() => { leftAt = -Infinity; requestAnimationFrame(frame); });
