import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { countSheets } from '../src/lib/sheets.ts';

const dir = new URL('../printables/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.html')).map(f => ({ f, html: readFileSync(new URL(f, dir), 'utf8').replace(/<!--[\s\S]*?-->/g, '') }));

test('every handout belongs to a lesson and has whole sheets', () => {
	assert.ok(files.length >= 5);
	for (const { f, html } of files) {
		assert.ok(existsSync(new URL(`../hexagons/${f.replace('.html', '.md')}`, import.meta.url)), `${f}: no lesson with this name`);
		assert.ok(countSheets(html) >= 1, `${f}: no pages`);
		assert.equal((html.match(/<div\b/g) ?? []).length, (html.match(/<\/div>/g) ?? []).length, `${f}: a div is not closed`);
	}
	assert.equal(countSheets(files.find(x => x.f === 'hex-future-city.html')!.html), 3);
});

test('handouts carry no scripts and use the words we use', () => {
	for (const { f, html } of files) {
		assert.doesNotMatch(html, /<script|\son\w+=|javascript:/i, f);
		assert.doesNotMatch(html, /worksheet/i, f);
	}
});
