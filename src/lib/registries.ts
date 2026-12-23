/*
  registries.ts — the id lists that content collections validate against.

  Astro validates each content entry in isolation, so a zod schema cannot ask
  "does this badge id exist in skills/?" through `getCollection` (that runs
  after validation). Instead we read the ids straight off disk when
  content.config.ts loads, and the schemas refine against these sets.

  Kept deliberately dumb: a frontmatter `id:` line and a markdown table row are
  both simple enough to read with a regex, which avoids adding a YAML parser
  dependency just to bootstrap validation. If the shape of those files ever
  gets cleverer than this, swap in a real parser — don't grow the regex.

  Caveat worth knowing: Astro's content layer caches entry validation per file
  digest, so renaming a skill id will not re-flag the hexagons pointing at it
  until those hexagons change or `.astro/` is cleared. A clean build (CI, and
  `npm run build` after `rm -rf .astro`) always sees the truth.
*/

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;

/** Every .md under `dir`, recursively, skipping `_`-prefixed files. */
function markdownFiles(dir: string, skip: string[] = []): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
		if (entry.name.startsWith('.')) continue;
		const path = `${dir}/${entry.name}`;
		if (entry.isDirectory()) out.push(...markdownFiles(path, skip));
		else if (
			entry.name.endsWith('.md') &&
			!entry.name.startsWith('_') &&
			!skip.includes(entry.name)
		) out.push(path);
	}
	return out;
}

/** The `id:` value from a file's YAML frontmatter block. */
function frontmatterId(path: string): string {
	const text = readFileSync(join(ROOT, path), 'utf8');
	const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!frontmatter) throw new Error(`${path}: no frontmatter block`);
	const id = frontmatter[1].match(/^id:[ \t]*["']?([^"'\s]+)["']?[ \t]*$/m);
	if (!id) throw new Error(`${path}: frontmatter has no \`id:\``);
	return id[1];
}

function idsIn(dir: string, skip: string[] = []): ReadonlySet<string> {
	const ids = new Map<string, string>();
	for (const path of markdownFiles(dir, skip)) {
		const id = frontmatterId(path);
		const seen = ids.get(id);
		// Ids are the join key for class records (D21) — a duplicate is a bug
		// that would silently merge two things, so it stops the build.
		if (seen) throw new Error(`Duplicate id "${id}" in ${dir}/: ${seen} and ${path}`);
		ids.set(id, path);
	}
	return new Set(ids.keys());
}

/** Skill (badge) ids. Referenced by hexagon `badges` — hard-fail (D16). */
export const skillIds = idsIn('skills', ['stages.md']);

/** Hexagon ids. Referenced by hexagon `sequence` — soft-warn (D16). */
export const hexagonIds = idsIn('hexagons');

/**
 * Canonical material ids, read from the `| id | what it is |` table in
 * materials/_README.md — that README is the registry (D24), so parsing it
 * keeps one source of truth rather than mirroring the list into code.
 * Referenced by hexagon `materials` — soft-warn (D24).
 */
export const materialIds: ReadonlySet<string> = new Set(
	readFileSync(join(ROOT, 'materials/_README.md'), 'utf8')
		.split('\n')
		.map(line => line.match(/^\|\s*([a-z0-9][a-z0-9-]*)\s*\|/)?.[1])
		.filter((id): id is string => Boolean(id))
);

/*
  Soft-warn plumbing. Zod's `.refine` can only pass or fail, so "warn but
  build" is a console.warn from inside a superRefine. Warnings are deduped
  because the dev server re-validates on every change and a nagging log
  teaches people to ignore it.
*/
const warned = new Set<string>();

export function softWarn(where: string, message: string) {
	const line = `[living-lessons] ${where}: ${message}`;
	if (warned.has(line)) return;
	warned.add(line);
	console.warn(line);
}
