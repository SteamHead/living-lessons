// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
	// Deploys as a Cloudflare Worker, NOT Pages (see wrangler.jsonc, whose
	// `main` points at this adapter's server entrypoint). Pages are
	// prerendered static by default and served via the ASSETS binding.
	// Mirrors steamhead-site-rebuild so both repos share one setup.
	// Astro 7 defaults `compressHTML` to 'jsx', which strips whitespace between
	// inline elements. Verified harmless on today's content (no glued words in
	// any rendered hexagon body), but set to `true` to match the template: the
	// failure mode is teaching prose projected to a classroom with words run
	// together, and it fails silently. Drop it if it ever costs anything.
	compressHTML: true,
	// NOTE: Astro 7's native Markdown pipeline runs NEITHER remark nor rehype
	// plugins. We have none, so the fast default is right. If you ever add one,
	// it will do nothing until you add `@astrojs/markdown-remark` and set
	// `markdown: { processor: unified() }` — the template hit exactly this.
	adapter: cloudflare(),
	// We use no server sessions. Left on, the adapter adds a "SESSION" storage
	// binding with no id, and Cloudflare's preview builds (`wrangler preview`) fail.
	session: false,
	vite: {
		// One codebase, two builds (docs/changelog-2026-12-24.md):
		//   npm run build            -> public: only `public: true` classes + a sample class
		//   npm run build:classroom  -> every class file, for the teacher's own site
		define: { __CLASSROOM__: JSON.stringify(process.env.LL_SITE === 'classroom') },
	},
	// No `site` yet — the production URL for Living Lessons is still open
	// (docs/decisions.md, "Subdomain/URL for Living Lessons"). Milestone 1
	// ships to a workers.dev preview URL.
});
