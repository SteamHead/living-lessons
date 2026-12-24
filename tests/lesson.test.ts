import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { buildLesson, buildMinutes, gradesIn, inline, rubric, screenLine } from '../src/lib/lesson.ts';

const dir = new URL('../hexagons/', import.meta.url);
const protocolIds = ['gallery-walk', 'partner-share', 'pbl-carousel-walk'];
const files = readdirSync(dir).filter(f => f.startsWith('hex-')).map(f => {
	const [, front, body] = readFileSync(new URL(f, dir), 'utf8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)!;
	const sessions = Number(front.match(/^sessions: (\d+)/m)![1]);
	const buildTime = front.match(/^build_time: "(.+)"/m)![1];
	const badges = [...front.matchAll(/^\s+level: (\d)/gm)].length;
	return { f, body, sessions, badges, lesson: buildLesson(body, { buildTime, sessions, protocolIds }) };
});

test('every hexagon in the library becomes a complete lesson', () => {
	assert.ok(files.length >= 23);
	for (const { f, lesson, sessions, badges } of files) {
		for (let n = 1; n <= sessions; n++) {
			const seen = lesson.slides.filter(s => !s.session || s.session === n);
			for (const phase of ['Inspire', 'Mini-Lesson', 'Challenge', 'Reflect', 'Share']) {
				assert.ok(seen.some(s => s.phase === phase), `${f} session ${n} has no ${phase} slide`);
			}
		}
		for (const s of lesson.slides) {
			if (['text', 'goal', 'build'].includes(s.kind)) assert.ok(s.headline, `${f}: empty ${s.phase} slide`);
			if (s.kind === 'rules') assert.ok(s.requirements!.length && s.constraints!.length, `${f}: missing requirements or constraints`);
			if (s.kind === 'reflect') assert.equal(s.tiers!.length, 3, `${f}: needs three reflection tiers`);
		}
		assert.equal(lesson.evidence.length, badges, `${f}: badge evidence does not match its badges`);
		assert.ok(lesson.minutes >= 10 && lesson.minutes <= 60, `${f}: odd build time ${lesson.minutes}`);
	}
});

test('no leftover markdown reaches the screen', () => {
	for (const { f, lesson } of files) {
		const text = lesson.slides.flatMap(s => [s.headline, s.lede, ...(s.requirements ?? []), ...(s.constraints ?? []),
			...(s.tiers ?? []), ...s.notes.map(n => n.html)]).concat(lesson.evidence).join('\n');
		assert.doesNotMatch(text, /\*|^>|undefined/m, f);
	}
});

test('teacher-only text is never projected', () => {
	const { lesson } = files.find(x => x.f === 'hex-simple-circuits.md')!;
	const projected = lesson.slides.map(s => `${s.headline} ${s.lede}`).join(' ');
	assert.doesNotMatch(projected, /step back|See who keeps trying/);
	const notes = lesson.slides.flatMap(s => s.notes).map(n => n.html).join(' ');
	assert.match(notes, /step back/);
	assert.match(notes, /See who keeps trying/);
});

test('a multi-session hexagon opens differently each time', () => {
	const { lesson } = files.find(x => x.f === 'hex-arcade-escape-room.md')!;
	const opening = (n: number) => lesson.slides.find(s => !s.session || s.session === n)!;
	assert.match(opening(1).headline!, /locked door/);
	assert.match(opening(2).headline!, /storyboard panels/);
	assert.match(opening(3).headline!, /Play your own game/);
	assert.equal(lesson.protocol, 'partner-share');
});

test('build times', () => {
	assert.equal(buildMinutes('12-15 min'), 15);
	assert.equal(buildMinutes('20 min'), 20);
	assert.equal(buildMinutes('2 x 30-40 min'), 40);
	assert.equal(buildMinutes('5 min plan + 15 min build'), 20);
	assert.equal(buildMinutes('30-40 min per session (plus log visits between sessions)'), 40);
});

test('screen lines and inline text', () => {
	assert.deepEqual(screenLine('> Big.\n> Small one.\n\nTeacher text.'), { headline: 'Big.', lede: 'Small one.', rest: 'Teacher text.' });
	assert.equal(screenLine('Only teacher text.').headline, undefined);
	assert.equal(inline('a **b** and *c* <script>'), 'a <strong>b</strong> and <em>c</em> &lt;script&gt;');
});

test('rubric lines drop the AI-draft marker and undefined rungs', () => {
	const body = '**1 — Introductory.** *Not introduced at this level.*\n\n**2 — Early.** *(AI draft — review)* Watch a\nmentor.\n\n## Notes\n';
	assert.deepEqual(rubric(body, [2]), { 2: 'Watch a mentor.' });
});

test('a class grade can be a range', () => {
	assert.deepEqual(gradesIn('3'), ['3']);
	assert.deepEqual(gradesIn('K'), ['K']);
	assert.deepEqual(gradesIn('K-2'), ['K', '1', '2']);
	assert.deepEqual(gradesIn('3-5'), ['3', '4', '5']);
});
