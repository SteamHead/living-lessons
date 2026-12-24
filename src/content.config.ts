/*
  Astro Content Collections — Living Lessons.

  The content folders at the repo root (skills/, hexagons/, …) are the source
  of truth and their shapes are fixed by each folder's _README.md. These
  schemas are those READMEs expressed in zod, so a malformed file fails the
  build instead of publishing broken (the steamhead-site-rebuild convention).

  `.strict()` everywhere: an unknown frontmatter key is an error, not a shrug.
  That is what keeps AI-drafted content from quietly inventing fields.

  Cross-collection references can't be resolved from inside a schema, so they
  refine against id sets read off disk in src/lib/registries.ts:
    - hexagon `badges` ids     -> hard-fail   (D16)
    - hexagon `sequence` ids   -> soft-warn   (D16; forward references allowed)
    - hexagon `materials` ids  -> soft-warn   (D24; authoring stays fast)
*/

import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { skillIds, hexagonIds, materialIds, softWarn } from './lib/registries';

// Content lives OUTSIDE src/ on purpose: the libraries are CC BY 4.0 and must
// stay independently forkable, so app code never mixes in with them (D25).
const library = (base: string, skip: string[] = []) =>
	glob({ pattern: ['**/*.md', '!**/_*.md', ...skip.map(s => `!${s}`)], base });

const LEVEL = z.number().int().min(1).max(5);

// ---------------------------------------------------------------------------
// skills/ — the badge taxonomy. 22 core badges, 2 chart placeholders,
// 26 tool skills; each with a five-level depth ladder. Schema: skills/_README.md
// ---------------------------------------------------------------------------
const skills = defineCollection({
	loader: library('./skills', ['stages.md']),
	schema: z.object({
		// Stable forever; display `name` may change (D15). Key off the id.
		id:      z.string(),
		name:    z.string(),
		domain:  z.enum(['heart', 'head', 'hand']),
		// Core badges sit in a stage; tool skills sit in a wing + group.
		// Exactly one of those two shapes — enforced below.
		stage:   z.enum(['get-inspired', 'empathize', 'define', 'ideate', 'prototype', 'test', 'share']).nullable(),
		wing:    z.enum(['fabrication', 'digital']).nullable(),
		group:   z.enum(['hand-crafts', 'power-tools', 'automated-fabrication', 'circuit-design', 'media', 'coding', 'computer-foundations']).nullable(),
		kind:    z.enum(['core', 'tool', 'placeholder']),
		// Get Inspired / Share bookend twins (D14): the id of the opposite badge.
		pair:    z.string().optional(),
		// Position in its column; 1 = top = easier (D11).
		order:   z.number().int().positive(),
		summary: z.string(),
		// Which of the five depth levels have rubrics. A skill that starts
		// above level 1 is deliberate, not missing data.
		levels_defined:    z.array(LEVEL).default([]),
		// AI-drafted rungs awaiting human review — never silently rewritten.
		ai_drafted_levels: z.array(LEVEL).default([]),
		status:  z.enum(['canonical', 'needs-review']),
		flags:   z.array(z.string()).default([]),
		source:  z.string(),
	}).strict().superRefine((skill, ctx) => {
		const fail = (path: string, message: string) =>
			ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

		if (skill.kind === 'tool') {
			if (skill.stage !== null) fail('stage', 'tool skills have no stage (they sit in a wing + group)');
			if (skill.wing === null)  fail('wing',  'tool skills need a wing');
			if (skill.group === null) fail('group', 'tool skills need a group');
		} else {
			if (skill.stage === null)  fail('stage', `${skill.kind} skills need a stage`);
			if (skill.wing !== null)   fail('wing',  'only tool skills have a wing');
			if (skill.group !== null)  fail('group', 'only tool skills have a group');
		}

		// A rubric can't be an AI draft unless it exists.
		for (const level of skill.ai_drafted_levels) {
			if (!skill.levels_defined.includes(level)) {
				fail('ai_drafted_levels', `level ${level} is AI-drafted but not in levels_defined`);
			}
		}
		// `status` is the review gate: AI drafts are never "canonical".
		if (skill.ai_drafted_levels.length > 0 && skill.status === 'canonical') {
			fail('status', 'has ai_drafted_levels, so status must be "needs-review"');
		}

		if (skill.pair && !skillIds.has(skill.pair)) {
			fail('pair', `unknown skill id "${skill.pair}"`);
		}
	}),
});

// ---------------------------------------------------------------------------
// hexagons/ — the activity library. Schema: hexagons/_README.md
// ---------------------------------------------------------------------------
const hexagons = defineCollection({
	loader: library('./hexagons'),
	schema: z.object({
		// Class completion records (D3/D21) reference this id, so it is the
		// stable join key into the private tier.
		id:    z.string(),
		// Number from the printed 2025-26 sheets; those were chapter
		// references, not stable ids (D15).
		legacy_number: z.number().int().positive().optional(),
		title: z.string(),
		// Suggestions, not the record: the teacher can swap skill or level
		// mid-class and the grant is stored per-class (D17). Never treated as
		// immutable by the app.
		badges: z.array(z.object({ id: z.string(), level: LEVEL }).strict()).min(1).max(3),
		// Teacher-only reflection aid (The Living Studio). Explicitly has NO
		// chart effect — badges are the only chart-driving mechanism (D16).
		skills_touched: z.array(z.string()).default([]),
		// Strings, and "K" is a grade.
		grades:   z.array(z.string()).min(1),
		// Exactly one — choosing the primary audience is a teaching decision,
		// not a data-model shrug (D23).
		audience: z.enum(['self', 'classmate', 'younger-students', 'school-staff', 'community', 'family']),
		sessions:   z.number().int().positive(),
		build_time: z.string(),
		// Suggested order, never enforced; forward references are allowed.
		sequence: z.object({
			before: z.array(z.string()).default([]),
			after:  z.array(z.string()).default([]),
		}).strict().default({ before: [], after: [] }),
		project_tags: z.array(z.string()).default([]),
		materials:    z.array(z.string()).default([]),
		reflection_default: z.enum(['tier1', 'tier2', 'tier3']),
		status: z.enum(['draft', 'field-tested', 'reviewed', 'retired']),
		// Open questions and provenance. Public, like `source` — and like
		// every other field, it carries no names of students, teachers, or
		// volunteers (D6).
		flags:  z.array(z.string()).default([]),
		source: z.string(),
	}).strict().superRefine((hex, ctx) => {
		// Hard-fail: a badge pointing at a skill that doesn't exist would put
		// a phantom on the class chart (D16).
		hex.badges.forEach((badge, i) => {
			if (!skillIds.has(badge.id)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['badges', i, 'id'],
					message: `unknown skill id "${badge.id}" — badge ids must exist in skills/`,
				});
			}
		});

		// Soft-warn: everything below is drift-prevention, not correctness.
		// Warning instead of failing is the point — authoring stays fast and
		// forward references keep working (D16, D24).
		for (const id of hex.skills_touched) {
			if (!skillIds.has(id)) softWarn(hex.id, `skills_touched "${id}" is not a skill id`);
		}
		for (const id of [...hex.sequence.before, ...hex.sequence.after]) {
			if (!hexagonIds.has(id)) softWarn(hex.id, `sequence references unknown hexagon "${id}"`);
		}
		for (const id of hex.materials) {
			if (!materialIds.has(id)) softWarn(hex.id, `material "${id}" is not in materials/_README.md`);
		}
	}),
});

// ---------------------------------------------------------------------------
// protocols/ — reusable classroom methods. Schema: protocols/_README.md
// ---------------------------------------------------------------------------
const protocols = defineCollection({
	loader: library('./protocols'),
	schema: z.object({
		id:         z.string(),
		title:      z.string(),
		kind:       z.enum(['sharing', 'feedback', 'grouping', 'reflection']),
		phases:     z.array(z.string()).min(1),
		group_size: z.enum(['solo', 'pairs', 'small-groups', 'whole-class', 'stations']),
		time:       z.string(),
		prep:       z.enum(['none', 'low', 'medium']),
		grades:     z.array(z.string()).min(1),
		noise:      z.enum(['quiet', 'medium', 'loud']),
		source:     z.string(),
		flags:      z.array(z.string()).default([]),
	}).strict(),
});

// ---------------------------------------------------------------------------
// classes/ — class identity cards (D21). Schema: classes/_README.md
// ---------------------------------------------------------------------------
const classes = defineCollection({
	loader: library('./classes'),
	schema: z.object({
		// The join key to everything recorded about a class. Stable forever.
		id:      z.string().regex(/^[a-z0-9-]+$/),
		name:    z.string(),
		school:  z.string(),
		city:    z.string(),
		country: z.string().length(2),
		lat:     z.number().min(-90).max(90),
		lng:     z.number().min(-180).max(180),
		year:    z.string().regex(/^\d{4}-\d{2}$/),
		// One grade, or a range for a mixed group: "K-2".
		grade:   z.string().regex(/^(K|\d{1,2})(-\d{1,2})?$/),
		section: z.string().regex(/^[A-Z]$/).optional(),
		status:  z.enum(['active', 'archived']),
		// D5: false keeps the class off the public site entirely.
		public:  z.boolean(),
		blurb:   z.string(),
		flags:   z.array(z.string()).default([]),
	}).strict(),
});

export const collections = { skills, hexagons, protocols, classes };
