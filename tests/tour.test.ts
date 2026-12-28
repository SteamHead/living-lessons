import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTour, middle, type City } from '../src/lib/tour.ts';

const places = JSON.parse(readFileSync(new URL('../design/atlas/places.json', import.meta.url), 'utf8'));

test('the tour visits every taught place exactly once', () => {
	const visited = buildTour(places.cities, places.tour).flatMap(s => s.cities.map(c => c.name)).sort();
	const taught = places.cities.filter((c: City) => c.status === 'taught').map((c: City) => c.name).sort();
	assert.deepEqual(visited, taught);
});

test('a new city gets its own stop, and a wrong name is caught', () => {
	const cities = [{ name: 'Oslo', iso_n3: '578', lat: 59.9, lng: 10.7, status: 'taught' }];
	assert.equal(buildTour(cities, [])[0].title, 'Oslo');
	assert.throws(() => buildTour(cities, [{ title: 'Norway', cities: ['Olso'], zoom: 2 }]), /not a taught city/);
	assert.throws(() => buildTour(cities, [{ title: 'Norway', cities: ['Oslo', 'Oslo'], zoom: 2 }]), /twice/);
});

test('a stop across the date line stays on that side of the world', () => {
	const [lng] = middle([{ lat: 0, lng: 179 }, { lat: 0, lng: -179 }]);
	assert.ok(Math.abs(lng) > 178);
});
