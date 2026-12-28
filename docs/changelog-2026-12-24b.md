# Changelog — 2026-12-24 (b): Sunset 2026-27 classes and D15 badges

- **classes/**: 18 Sunset files for 2026-27 (D36). The 12 Sunset and Ulloa files
  for 2025-26 are now `archived`: hidden from the front door, still on the map.
  Ulloa 2026-27 files wait until Living Lessons is used there.
- **Class schema**: optional `section`; `grade` can be a range ("K-2"), and the
  lesson picker offers lessons for every grade in it.
- **block-circuits.md** now displays as Craft Circuits, and **electro-craft.md**
  starts at L3 (D15). changelog-2026-07-18d says the circuits change was already
  on main; it was not on any branch, so the wording is a new AI draft, taken from
  D15 and the five hexagons' Badge Evidence. **Needs James's review.**
- The old circuits L4 (Grove Zero) is dropped: D15 starts kit work at L3, so the
  old L2 and L3 moved up one level each.
- **Both sites are live** at the D36 addresses and publish when `main` changes.
  The classroom site sits behind Cloudflare Access. Its extra `workers.dev`
  address and preview links are turned off in `wrangler.jsonc`.
