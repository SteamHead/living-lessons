// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
	// Deploys as a Cloudflare Worker, NOT Pages (see wrangler.jsonc, whose
	// `main` points at this adapter's server entrypoint). Pages are
	// prerendered static by default and served via the ASSETS binding.
	// Mirrors steamhead-site-rebuild so both repos share one setup.
	adapter: cloudflare(),
	// No `site` yet — the production URL for Living Lessons is still open
	// (docs/decisions.md, "Subdomain/URL for Living Lessons"). Milestone 1
	// ships to a workers.dev preview URL.
});
