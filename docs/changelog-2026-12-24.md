# Changelog — 2026-12-24: Milestone 2, the classroom version

## What works

- **Front door** (`/`): the Atlas with D27's click-to-zoom, and the active
  classes one click away underneath.
- **Class Page** (`/class/<id>/`): the skill chart, computed from lessons
  taught, then the class journal. Lessons can be planned ahead, taught,
  removed, and put back.
- **Stage Rail** (`/teach/<hexagon>/`): all 23 hexagons, built from their
  markdown. Six phases, build timer, teacher notes, three reflection depths,
  three share protocols, badge swap (D17), lesson close.
- **Keep a copy**: a backup file of every class on this computer (D34).
- **Two builds**, public and classroom (D35).

## Different from the prototypes, on purpose

- Teacher cues are one **Teacher notes** panel (N key), not hover icons: the
  design brief rules out anything that depends on hovering.
- The build slide is mostly a clock, with the requirements beside it. The
  prototype's "Everyone can / Push further" text is teacher-facing in the
  hexagon files, so it is in the notes.
- Badges start unawarded at lesson close. The teacher confirms each one (D16).

## Not built

D1 and sign-in; photos and journal posts; editing content in the browser; the
Living Studio; the Atlas's year timeline (the year filter in the list covers it).

## Needs James

- **Class files for 2026-27.** The newest in `classes/` are 2025-26.
- **`block-circuits` never got D15's rewrite.** D15 says the badge displays as
  "Craft Circuits" with coin cell + LED at L1 and copper tape at L2. The skill
  file still says "Block Circuits", with snap-together bricks at L1. Five
  hexagons award it. D15's Electro Craft change is missing too.
- **Screen lines** in all 23 hexagons are AI drafts (D33).
- The two `hex-simple-circuits` images are still placeholders, so no slide uses
  them.

## Tested

`npm test`; a full lesson in Chromium, including reload mid-lesson, backup and
restore on a second browser; every slide of every hexagon measured for cut-off
text at 1920x1080, 1280x720 and 1024x768. **Not tested:** a real projector, a
real clicker, Safari or Firefox.
