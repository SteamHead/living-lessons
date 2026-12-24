/*
  The Atlas's behaviour, as decided in D27: click a pin and the map zooms to
  it, or zooms just far enough to split a crowd of pins; click again to open
  the list. Zoom stops at 6x because the base map has no detail beyond that.
*/
import '../../design/atlas/atlas-projection.js';
import { $, el, pageData } from './dom';

interface Klass { id: string; name: string; school: string; year: string }
interface Pin { city: string; lat: number; lng: number; classes: Klass[] }
declare const AtlasMap: { project(lng: number, lat: number, variant: string): [number, number]; params: any };

const { pins } = pageData<{ pins: Pin[] }>();
const [, , VW, VH] = AtlasMap.params.pacific.viewBox as number[];
const MAX_ZOOM = 6, LONE_ZOOM = 4.5, CROWD_PX = 68, PAD = 110, GLIDE_MS = 420;
const map = $('map'), basemap = $('basemap'), flyout = $('flyout');
const xy = new Map(pins.map(p => [p, AtlasMap.project(p.lng, p.lat, 'pacific')]));

interface View { k: number; x: number; y: number }
let view: View = { k: 1, x: 0, y: 0 }, tween = 0;
let opened = new Set<Pin>();   // already pulled clear, so the next click opens the list

const size = () => ({ W: map.clientWidth, H: map.clientHeight, s: map.clientWidth / VW });
const onScreen = (p: Pin) => { const { s } = size(), [x, y] = xy.get(p)!; return [view.x + view.k * s * x, view.y + view.k * s * y]; };
function centred(x: number, y: number, k: number): View {
	const { W, H, s } = size();
	const hold = (v: number, room: number, full: number) => full <= room ? (room - full) / 2 : Math.min(0, Math.max(room - full, v));
	return { k, x: hold(W / 2 - k * s * x, W, k * s * VW), y: hold(H / 2 - k * s * y, H, k * s * VH) };
}
const HOME = () => centred(VW / 2, VH / 2, 1);

function groups(): Pin[][] {
	const out: Pin[][] = [];
	for (const p of pins) {
		const [x, y] = onScreen(p);
		const near = out.find(g => g.some(q => { const [a, b] = onScreen(q); return Math.hypot(a - x, b - y) < CROWD_PX; }));
		if (near) near.push(p); else out.push([p]);
	}
	return out;
}

function render() {
	basemap.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`;
	$('whole').hidden = view.k < 1.01;
	const { W, H } = size();
	$('pins').replaceChildren(...groups().flatMap(g => {
		const at = g.map(onScreen), x = at.reduce((n, p) => n + p[0], 0) / g.length, y = at.reduce((n, p) => n + p[1], 0) / g.length;
		if (x < -30 || y < -30 || x > W + 30 || y > H + 30) return [];
		const n = g.reduce((sum, p) => sum + p.classes.length, 0);
		const pin = el('button', { class: 'pin', onclick: () => clicked(g) },
			el('span', { class: 'hex' }, n ? String(n) : g.length > 1 ? String(g.length) : ''),
			el('span', { class: 'label' }, g.length > 1 ? `${g.length} places` : g[0].city));
		pin.style.left = `${x}px`; pin.style.top = `${y}px`;
		return [pin];
	}));
}
function glide(to: View, then?: () => void) {
	cancelAnimationFrame(tween);
	const from = view, start = performance.now();
	const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : GLIDE_MS;
	const frame = (now: number) => {
		const p = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1, e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
		view = { k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
		render();
		if (p < 1) tween = requestAnimationFrame(frame); else then?.();
	};
	tween = requestAnimationFrame(frame);
}

function clicked(g: Pin[]) {
	closeList();
	if (g.length === 1) {
		if (opened.has(g[0])) return openList(g);
		const [x, y] = xy.get(g[0])!;
		opened = new Set(g);
		return glide(centred(x, y, Math.max(view.k, LONE_ZOOM)));
	}
	const { W, H, s } = size(), pts = g.map(p => xy.get(p)!);
	const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
	const spanX = Math.max(...xs) - Math.min(...xs), spanY = Math.max(...ys) - Math.min(...ys);
	let closest = Infinity;
	pts.forEach((a, i) => pts.slice(i + 1).forEach(b => { closest = Math.min(closest, Math.hypot(a[0] - b[0], a[1] - b[1])); }));
	const pad = Math.min(PAD, W / 5);
	const showsAll = Math.min(spanX ? (W - pad * 2) / (s * spanX) : Infinity, spanY ? (H - pad * 2) / (s * spanY) : Infinity);
	const splits = closest > 0 ? (CROWD_PX * 1.6) / (s * closest) : MAX_ZOOM;
	const k = Math.max(1, Math.min(splits, showsAll, MAX_ZOOM));
	opened = new Set(g);
	// Some neighbours (three Big Island towns) never separate at a sane zoom.
	// If the map can't open the group any further, open a list of it instead.
	if (k <= view.k * 1.05) return openList(g);
	glide(centred((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, k), () => {
		const still = groups().filter(x => x.length > 1 && x.some(p => g.includes(p)));
		if (still.some(x => x.length === g.length)) openList(g);
	});
}

// --- the list ---------------------------------------------------------------
let listed: Pin[] = [], year: string | null = null;
function openList(g: Pin[]) { listed = g; year = null; drawList(); }
function closeList() { flyout.hidden = true; }
function drawList() {
	const parts: HTMLElement[] = [];
	if (year) parts.push(el('button', { class: 'pill', onclick: () => { year = null; drawList(); } }, `${year} ✕`));
	for (const pin of listed) {
		const list = pin.classes.filter(c => !year || c.year === year)
			.sort((a, b) => b.year.localeCompare(a.year) || a.school.localeCompare(b.school) || a.id.localeCompare(b.id));
		if (year && !list.length) continue;
		parts.push(el('h2', {}, pin.city));
		if (!list.length) parts.push(el('p', {}, 'We’ve taught here.'));
		for (const school of new Set(list.map(c => c.school))) {
			parts.push(el('h3', {}, school), el('ul', {}, ...list.filter(c => c.school === school).map(c => el('li', {},
				el('a', { href: `/class/${c.id}/` }, c.name),
				...(year ? [] : [el('button', { onclick: () => { year = c.year; drawList(); } }, c.year)])))));
		}
	}
	parts.push(el('button', { class: 'quiet', onclick: closeList }, 'Close'));
	flyout.replaceChildren(...parts);
	flyout.hidden = false;
	flyout.scrollTop = 0;
}

function home() { closeList(); opened = new Set(); glide(HOME()); }
$('whole').onclick = home;
document.addEventListener('keydown', e => { if (e.key === 'Escape') flyout.hidden ? home() : closeList(); });
new ResizeObserver(() => { cancelAnimationFrame(tween); opened = new Set(); view = HOME(); render(); }).observe(map);
