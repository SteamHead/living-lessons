# Materials

Canonical ids for the physical materials hexagons reference. Every `materials:`
entry in a hexagon should use an id from this list. Validation is **soft-warn**
(a typo or new material warns but doesn't block authoring) — when you add a new
material, add its id here too.

Why a registry: materials are referenced by every hexagon, so a canonical list
prevents drift (we had `leds` and `leds-assorted-colors` as two ids for one
thing). Later, each id can carry a prep note or a printable-PDF link (e.g.
constraint cards).

## The list

| id | what it is |
|---|---|
| paper | plain paper |
| cardboard | corrugated cardboard |
| card-stock | heavier card / foam core |
| poster-paper | large poster / chart paper |
| sticky-notes | sticky notes |
| upcycle-materials | clean recycling: tubes, containers, caps, scrap |
| scissors | scissors |
| cardboard-cutters | safety cardboard knives |
| surface-protection | cutting mats or scrap board to cut on |
| tape | general tape |
| blue-tape | painter's / masking tape |
| copper-tape | conductive copper tape |
| hot-glue-guns | hot glue guns |
| hot-glue-sticks | glue sticks for the hot glue gun |
| rulers | rulers |
| meterstick | meter stick |
| crayons | crayons |
| pencils | pencils |
| coloring-pencils | colored pencils |
| markers | markers |
| string | string / yarn |
| popsicle-sticks | craft sticks |
| foil | aluminum foil |
| weights | cans or weights for load tests |
| timer | visible timer |
| clipboards | clipboards for working away from a table |
| zipper-bags | zip-top bags (kit sorting, outdoor weatherproofing) |
| coin-batteries | CR2032 coin cells |
| batteries | AA battery packs for boards — coin cells are `coin-batteries` |
| leds | LEDs (single color or assorted — one id) |
| alligator-clips | alligator-clip leads |
| makeymakey-kits | MakeyMakey kits |
| microbits | micro:bit boards |
| usb-cables | USB cables for flashing boards |
| laptops | student laptops |
| control-worksheets | printed control-practice worksheets |
| box-templates | printed box nets / fold templates |
| marbles | marbles and other small things that roll |
| modeling-clay | soft modeling clay |
| cups | disposable or reused cups |
| dc-motors | small battery-powered motors, geared or plain, with wires attached |
| motor-wheels | wheels that push onto a geared motor |
| motor-fans | small plastic fans that push onto a motor shaft |
| battery-holders | AAA battery holders with wires, batteries included — packs for boards are `batteries` |
| zip-ties | zip ties |
| metal-objects | assorted conductive test objects |
| black-fabric | black fabric (backdrop / craft) |
| constraint-cards | printed design-constraint cards (James-owned; printable PDF TBD) |

New materials: add a row, keep ids lowercase-hyphenated, prefer the shortest
clear name. Merge synonyms rather than adding near-duplicates.
