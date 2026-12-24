import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chart, empty, localDate, merge, parse, removeLesson, saveLesson, type LessonRecord } from '../src/lib/records.ts';

const lesson = (id: string, badges: [string, number][], classId = 'a-g1-2025'): LessonRecord =>
	({ id, classId, hexId: 'hex-x', date: '2025-09-01', badges: badges.map(([id, level]) => ({ id, level })) });

test('experience counts every time; depth keeps the highest level', () => {
	let r = saveLesson(empty(), lesson('1', [['card-craft', 4]]));
	r = saveLesson(r, lesson('2', [['card-craft', 1], ['sketching', 2]]));
	r = saveLesson(r, lesson('3', [['card-craft', 5]], 'other-class'));
	assert.deepEqual(chart(r, 'a-g1-2025'), { 'card-craft': { experience: 2, depth: 4 }, sketching: { experience: 1, depth: 2 } });
});

test('saving the same lesson twice updates it instead of double counting', () => {
	let r = saveLesson(empty(), lesson('1', [['card-craft', 1]]));
	r = saveLesson(r, lesson('1', [['card-craft', 2]]));
	assert.deepEqual(chart(r, 'a-g1-2025'), { 'card-craft': { experience: 1, depth: 2 } });
	assert.deepEqual(chart(removeLesson(r, '1'), 'a-g1-2025'), {});
});

test('teaching a planned lesson takes one copy off the plan', () => {
	const planned = { ...empty(), plans: { 'a-g1-2025': ['hex-y', 'hex-x', 'hex-x'] } };
	const once = saveLesson(planned, lesson('1', []));
	assert.deepEqual(once.plans['a-g1-2025'], ['hex-y', 'hex-x']);
	assert.deepEqual(saveLesson(once, lesson('1', [])).plans['a-g1-2025'], ['hex-y', 'hex-x']);
});

test('backups round-trip, merge without duplicates, and never overwrite this device', () => {
	const here = saveLesson(empty(), lesson('1', [['card-craft', 3]]));
	const there = saveLesson(saveLesson(empty(), lesson('1', [['card-craft', 1]])), lesson('2', [['sketching', 1]]));
	const once = merge(here, parse(JSON.stringify(there)));
	assert.equal(once.added, 1);
	assert.equal(chart(once.records, 'a-g1-2025')['card-craft'].depth, 3);
	assert.equal(merge(once.records, there).added, 0);
});

test('a file that is not a backup is refused', () => {
	for (const text of ['', 'hello', '{}', '{"version":2,"lessons":[]}', '{"version":1,"lessons":[{"id":"<img>"}]}',
		'{"version":1,"lessons":[{"id":"1","classId":"a","hexId":"b","badges":[{"id":"c","level":9}]}]}']) {
		assert.throws(() => parse(text), /not a Living Lessons backup/);
	}
});

test('dates are local, not UTC', () => {
	assert.equal(localDate(new Date(2026, 0, 5, 23, 30)), '2026-01-05');
});
