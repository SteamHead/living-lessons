/*
  catalog.ts — the curriculum, shaped for the classroom screens. Build time only.

  Pages prerender inside Cloudflare's runtime, which has no file access, so
  nothing here may import registries.ts (it reads from disk) — the build hangs.
*/
import { getCollection } from 'astro:content';
import { DEMO_CLASS } from '../data/demo';
import { rubric } from './lesson';

export const LEVEL_NAMES = ['Introductory', 'Early', 'Preparatory', 'Intermediate', 'Advanced'];

/** Chart columns, left to right: the journey of a project (skills/stages.md). */
export const STAGES = [
	{ id: 'get-inspired', name: 'Get Inspired' },
	{ id: 'empathize', name: 'Empathize' },
	{ id: 'define', name: 'Define' },
	{ id: 'ideate', name: 'Ideate' },
	{ id: 'prototype', name: 'Prototype' },
	{ id: 'test', name: 'Test' },
	{ id: 'share', name: 'Share' },
] as const;

export const WINGS = [
	{ id: 'fabrication', name: 'Fabrication Tools' },
	{ id: 'digital', name: 'Digital Tools' },
] as const;

const GROUPS: string[] = [...STAGES, ...WINGS].map(g => g.name);

export interface Skill {
	id: string; name: string; summary: string; domain: string;
	stage: string | null; wing: string | null; group: string;
	levels: Record<number, string>;
	order: number;
}

/** Every awardable badge. Placeholders are chart furniture, not badges (D11). */
export async function getSkills(): Promise<Skill[]> {
	return (await getCollection('skills'))
		.filter(s => s.data.kind !== 'placeholder')
		.map(({ data: d, body }) => ({
			id: d.id, name: d.name, summary: d.summary, domain: d.domain, stage: d.stage, wing: d.wing,
			group: d.stage ? STAGES.find(s => s.id === d.stage)!.name : WINGS.find(w => w.id === d.wing)!.name,
			levels: rubric(body ?? '', d.levels_defined), order: d.order,
		}))
		// Project order, then easier badges first within a column (D11).
		.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order);
}

/**
 * The classes this build may show. The public site gets only classes a teacher
 * switched to `public: true` (D5), plus one invented sample class.
 */
export async function getClasses() {
	const all = (await getCollection('classes')).map(c => ({ ...c.data, demo: false }));
	const ids = new Set<string>();
	for (const c of all) {
		if (ids.has(c.id)) throw new Error(`Duplicate class id "${c.id}" — class ids are the key for everything recorded.`);
		ids.add(c.id);
	}
	if (__CLASSROOM__) {
		if (!all.some(c => c.status === 'active')) console.warn('[living-lessons] no class is `status: active`, so the front page has nothing to teach');
		return all;
	}
	return [
		{ ...DEMO_CLASS, country: '', lat: 0, lng: 0, status: 'active' as const, public: true, flags: [], demo: true },
		...all.filter(c => c.public),
	];
}

/** JSON for an inline <script>, safe even if a string contains "</script>". */
export const inlineJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
