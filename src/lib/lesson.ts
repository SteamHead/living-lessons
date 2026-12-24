/*
  lesson.ts — turns one hexagon's markdown body into projected slides.

  The hexagon file stays the only source: nothing here stores lesson text.
  Two audiences share that file, and the split matters:
    - the CLASS sees short, large text (`headline`, `lede`, `items`)
    - the TEACHER gets everything else as `notes`, one key press away

  Hook and Mini-Lesson are written to the teacher ("Hand out the caddies and
  step back"), so they are never projected as-is. What the class sees there is
  a blockquote at the top of the section — a "screen line":

      ## Hook

      > No instructions today.
      > These two parts can make light. You and your table will figure out how.

      Hold up the two parts: a coin battery and an LED. ...

  First quoted line = the big text; the rest = smaller text under it. A section
  with no screen line still works: it falls back to a neutral prompt.

  Pure functions, no Astro imports, so `npm test` can run them directly.
*/

export type Phase = 'Inspire' | 'Explore' | 'Mini-Lesson' | 'Challenge' | 'Reflect' | 'Share';

export interface Note { label: string; html: string }

export interface Slide {
	phase: Phase;
	kind: 'text' | 'goal' | 'rules' | 'build' | 'media' | 'reflect' | 'close' | 'share';
	/** Only shown in this session of a multi-session hexagon; absent = always. */
	session?: number;
	eyebrow?: string;
	headline?: string;
	lede?: string;
	requirements?: string[];
	constraints?: string[];
	tiers?: string[];
	media?: { src: string; alt: string; video: boolean };
	notes: Note[];
}

export interface Lesson {
	slides: Slide[];
	/** Badge Evidence look-fors, in the same order as frontmatter `badges`. */
	evidence: string[];
	/** Protocol id named in the Tier 2 reflection, when there is one. */
	protocol?: string;
	minutes: number;
}

/** The grades a class covers: "3" -> [3]; a mixed group "K-2" -> [K, 1, 2]. */
export function gradesIn(grade: string): string[] {
	const [from, to = from] = grade.split('-').map(g => (g === 'K' ? 0 : Number(g)));
	return Array.from({ length: to - from + 1 }, (_, i) => (from + i === 0 ? 'K' : String(from + i)));
}

export const PHASES: { name: Phase; domain: 'heart' | 'head' | 'hand' }[] = [
	{ name: 'Inspire', domain: 'heart' },
	{ name: 'Explore', domain: 'heart' },
	{ name: 'Mini-Lesson', domain: 'head' },
	{ name: 'Challenge', domain: 'hand' },
	{ name: 'Reflect', domain: 'hand' },
	{ name: 'Share', domain: 'heart' },
];

// --- a deliberately small markdown renderer --------------------------------
// Astro can only render a whole file, and we need single sentences out of the
// middle of one. Bold, italic, links, paragraphs and lists are all the hexagon
// schema uses inside these sections.

const escapeHtml = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function inline(text: string): string {
	return escapeHtml(text.replace(/\s+/g, ' ').trim())
		.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
		.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
		.replace(/(^|[^\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)/g, '$1<em>$2</em>');
}

export function bullets(block: string): string[] {
	const out: string[] = [];
	for (const line of block.split('\n')) {
		const start = line.match(/^\s*(?:-|\d+\.)\s+(.*)$/);
		if (start) out.push(start[1]);
		else if (out.length && line.trim()) out[out.length - 1] += ` ${line.trim()}`;
	}
	return out;
}

export function blocks(text: string): string {
	return text.trim().split(/\n\s*\n/).filter(Boolean).map(block => {
		const first = block.search(/^\s*(?:-|\d+\.)\s/m);
		if (first < 0) return `<p>${inline(block)}</p>`;
		const lead = block.slice(0, first).trim();
		const tag = /^\s*\d/.test(block.slice(first)) ? 'ol' : 'ul';
		const items = bullets(block.slice(first)).map(i => `<li>${inline(i)}</li>`).join('');
		return `${lead ? `<p>${inline(lead)}</p>` : ''}<${tag}>${items}</${tag}>`;
	}).join('');
}

/** `## Heading` sections of a body, keyed by heading. */
export function sections(body: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const part of body.split(/^## /m).slice(1)) {
		const nl = part.indexOf('\n');
		out[part.slice(0, nl).trim()] = part.slice(nl + 1).trim();
	}
	return out;
}

/** Splits a section into its screen line (leading blockquote) and the rest. */
export function screenLine(section: string): { headline?: string; lede?: string; rest: string } {
	const lines = section.split('\n');
	const quoted: string[] = [];
	while (lines[0]?.startsWith('>')) quoted.push(lines.shift()!.replace(/^>\s?/, '').trim());
	const [headline, ...more] = quoted.filter(Boolean);
	return { headline, lede: more.join(' ') || undefined, rest: lines.join('\n').trim() };
}

/** Pulls image lines and bare video links out of a section, onto their own slides. */
function takeMedia(section: string) {
	const media: NonNullable<Slide['media']>[] = [];
	const rest = section
		.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => { media.push({ src, alt, video: false }); return ''; })
		.replace(/^\s*(https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|vimeo\.com)\/\S+)\s*$/gm,
			(_, src) => { media.push({ src, alt: 'Video', video: true }); return ''; });
	return { media, rest };
}

/** "12-15 min" -> 15; "5 min plan + 15 min build" -> 20; "2 x 30-40 min" -> 40. */
export function buildMinutes(text: string): number {
	const total = text.replace(/\(.*?\)/g, '').split('+')
		.map(part => part.match(/(\d+)(?:\s*[-–]\s*(\d+))?\s*min/))
		.reduce((sum, m) => sum + (m ? Number(m[2] ?? m[1]) : 0), 0);
	return total || 15;
}

/** Items shaped `- *Session 2 — Build it:* text`, or one plain paragraph for session 2. */
function bySession(text: string): { n: number; title?: string; text: string }[] {
	const items = bullets(text).flatMap(item => {
		const m = item.match(/^\*Session (\d+)(?:\s*—\s*(.+?))?:\*\s*(.*)$/s);
		return m ? [{ n: Number(m[1]), title: m[2], text: m[3] }] : [];
	});
	return items;
}

export function buildLesson(
	body: string,
	opts: { buildTime: string; sessions: number; protocolIds?: string[]; protocolTitle?: (id: string) => string },
): Lesson {
	const s = sections(body);
	const slides: Slide[] = [];
	const multi = opts.sessions > 1;
	const first = multi ? 1 : undefined;
	const add = (slide: Slide) => slides.push(slide);
	const addMedia = (phase: Phase, media: NonNullable<Slide['media']>[], session?: number) =>
		media.forEach(m => add({ phase, kind: 'media', media: m, session, notes: [] }));

	// Inspire
	add({ phase: 'Inspire', kind: 'text', session: first, eyebrow: 'Wonder question',
		headline: inline(s['Wonder Question'] ?? ''), notes: [] });
	const reentry = s['Re-entry Prompt'] ?? '';
	const reentries = bySession(reentry);
	if (reentry && !reentries.length) {
		reentries.push({ n: 2, text: reentry.replace(/^Session 2[^:]*:\s*/, '') });
	}
	for (const r of reentries) {
		const text = r.text.charAt(0).toUpperCase() + r.text.slice(1);
		add({ phase: 'Inspire', kind: 'text', session: r.n, eyebrow: 'Welcome back', headline: inline(text), notes: [] });
	}

	// Explore
	const hook = takeMedia(s['Hook'] ?? '');
	const h = screenLine(hook.rest);
	add({ phase: 'Explore', kind: 'text', session: first, eyebrow: 'Today',
		headline: inline(h.headline ?? 'Eyes up here.'), lede: h.lede && inline(h.lede),
		notes: [{ label: 'Hook', html: blocks(h.rest) }] });
	addMedia('Explore', hook.media, first);

	// Mini-Lesson
	const mini = takeMedia(s['Mini-Lesson'] ?? '');
	const steps = bySession(mini.rest);
	if (steps.length) {
		for (const step of steps) {
			add({ phase: 'Mini-Lesson', kind: 'text', session: step.n, eyebrow: `Session ${step.n} of ${opts.sessions}`,
				headline: inline(step.title ?? ''), notes: [{ label: 'Mini-lesson', html: blocks(step.text) }] });
		}
	} else {
		const m = screenLine(mini.rest);
		add({ phase: 'Mini-Lesson', kind: 'text', eyebrow: 'Mini-lesson',
			headline: inline(m.headline ?? 'One thing before you build.'), lede: m.lede && inline(m.lede),
			notes: [{ label: 'Mini-lesson', html: blocks(m.rest) }] });
	}
	addMedia('Mini-Lesson', mini.media);

	// Challenge — the quad, by its fixed labels
	const challenge = takeMedia(s['The Challenge'] ?? '');
	const quad: Record<string, string> = {};
	for (const part of challenge.rest.split(/^\*\*(?=[A-Z][^*\n]*:\*\*)/m).slice(1)) {
		const [label, ...text] = part.split(':**');
		quad[label.toLowerCase()] = text.join(':**').trim();
	}
	const floor = s['Floor & Ceiling'] ? [{ label: 'Floor and ceiling', html: blocks(s['Floor & Ceiling']) }] : [];
	const teacherGoal = quad['teacher goal'] ? [{ label: 'Watch for', html: blocks(quad['teacher goal']) }] : [];
	const requirements = bullets(quad['requirements'] ?? '').map(inline);
	const constraints = bullets(quad['constraints'] ?? '').map(inline);
	const goal = inline(quad['your goal'] ?? '');
	add({ phase: 'Challenge', kind: 'goal', eyebrow: 'Your goal', headline: goal, notes: teacherGoal });
	addMedia('Challenge', challenge.media);
	add({ phase: 'Challenge', kind: 'rules', requirements, constraints, notes: teacherGoal });
	add({ phase: 'Challenge', kind: 'build', eyebrow: 'Build time', headline: goal, requirements, notes: [...floor, ...teacherGoal] });
	if (s['Stretch Goal']) {
		const text = s['Stretch Goal'].replace(/^Finished early\?\s*/, '');
		add({ phase: 'Challenge', kind: 'text', eyebrow: 'Stretch goal', headline: 'Finished early?', lede: inline(text), notes: floor });
	}

	// Reflect
	const tierText = bullets(s['Reflection Menu'] ?? '').map(t => t.replace(/^\*\*Tier \d:\*\*\s*/, ''));
	const ids = opts.protocolIds ?? [];
	const protocol = ids.find(id => tierText[1]?.startsWith(id));
	if (protocol) tierText[1] = tierText[1].replace(protocol, opts.protocolTitle?.(protocol) ?? protocol);
	const evidence = bullets(s['Badge Evidence'] ?? '').map(t => t.replace(/^\*[^*]+\*:?\s*/, ''))
		.map(t => inline(t.charAt(0).toUpperCase() + t.slice(1)));
	add({ phase: 'Reflect', kind: 'reflect', tiers: tierText.map(inline), notes: [] });
	add({ phase: 'Reflect', kind: 'close', notes: [] });

	add({ phase: 'Share', kind: 'share', notes: [] });

	return { slides, evidence, protocol, minutes: buildMinutes(opts.buildTime) };
}

/** The five rubric lines of a skill file, keyed by level. Undefined rungs are absent. */
export function rubric(body: string, levelsDefined: number[]): Record<number, string> {
	const out: Record<number, string> = {};
	for (const m of body.matchAll(/^\*\*(\d) — [^*]+\*\*\s*(?:\*\(AI draft[^)]*\)\*\s*)?([\s\S]+?)(?=\n\s*\n|$(?![\s\S]))/gm)) {
		if (levelsDefined.includes(Number(m[1]))) out[Number(m[1])] = inline(m[2]);
	}
	return out;
}
