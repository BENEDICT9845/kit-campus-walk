# Top-view audit of the 3D campus

27 December 2026. Every check compares the 3D model with the 2026 aerial photo (20 cm) and the map data. Rerun with `python3 wide/audit.py`. Entrances and the edge were reworked after this audit (version 0.4); README.md has the current numbers.

## Building check, 28 December 2026

Every number on KIT's public site plan of Campus Süd (September 2025) was compared with the app, OpenStreetMap and the aerial photo, and every building was looked at in 3D from its sign.

- 23 numbered buildings were missing in search, because the map holds them as parts of other buildings. They are in `data/buildings.json`, together with the AStA container and 10 corrected names, signs or outlines, each with its reason.
- All buildings drawn stand where the aerial photo shows them. The Multifunktionshalle on the sports ground was missing and is drawn now; its height (8 m) is an estimate.
- All lecture halls of the official index are found by their official name. The index prints the Audimax as 30.90; its map and OpenStreetMap say 30.95, which the app uses.
- Not included on purpose: 30.29 (torn down), addresses in the city that belong to KIT (05.21, 08.03 and others), 07.30 and 07.31 (east of the map), sheds 40.43 B and C.
- Compared again with KIT's interactive campus plan: every campus number it lists is in the app, except 30.29 (torn down) and 20.44, 50.23 and 50.24, which it places at 20.40 and 50.26; searching for them leads there. It has numbers and places but no doors. A few of its points are off (10.31 lies 90 m from where its own map draws it), so the building outlines stay as OpenStreetMap and the aerial photo show them.
- It settled 30.80 (the court between 30.48 and 30.49), the size of 01.90 and the place of 50.12. 01.70 is in the city.
- 19 more doors come from doors that OpenStreetMap has inside its floor plans; 57 are still not known.
- Cannot be settled from open data: whether 10.82 is the annex behind 10.81, as OpenStreetMap says, or a part of 10.81, where the campus plan has its point.

## First audit

## Result in one table

| Check | Result | What was done |
|---|---|---|
| Buildings beside walkable paths | 617 from the city's 3D model, 63 only on the map | Map-only ones are drawn as plain blocks with estimated height |
| Buildings in the model that no longer stand | 4 confirmed by eye in the photo | Removed; listed in `data/removed_buildings.json` |
| Model buildings not on the map, remaining | 16, together 917 m² | 3 checked by eye and present; 13 small ones not yet checked, kept for now |
| Numbered KIT buildings | 142, all reachable | - |
| Outline matches the model (80% or more) | 130 of 142 | The other 12 are partly or fully map-only blocks |
| Trees standing on green in the photo | 99.5% of 2658 | Trees on roads and paths removed |
| Ground beside paths with a known type | 83% | The rest shows the photo itself |
| Paved ground that is green in the photo | 27% | Probably tree crowns above paving; the two cannot be told apart from above |
| Entrances | 70 mapped, 12 likely (a path ends at the wall), 60 unknown | Unknown ones end at the nearest side and say so |
| Edge of the walkable area | 97 places | Marked with a pale bar and a short message |
| Surroundings outside the campus | 248 buildings up to 170 m away | Plain blocks, for the view only |

## What the top view cannot tell

- **Wall colours and fronts.** Only roofs are visible from above. The map has a wall colour for 44 numbered buildings, a floor count for 124 and a construction year for 78. None of this is used yet.
- **Which door is the main one.** Paths ending at a wall give a likely door for 12 buildings. The other 60 need someone who knows the building.
- **Ground under trees.** Crowns hide what is below.
- **Passages through buildings.** Since version 0.4 routes always go around, also where a real passage exists.

## Numbered buildings whose outline the 3D model covers less than 80%

02.15 (36%), 02.16 (75%), 02.17 (76%), 10.62 (0%), 10.85 (75%), 11.11 (75%), 30.22 (57%), 30.37 (0%), 30.52 (0%), 30.81 (77%), 40.16 (55%), 40.41 (72%)

## Sources

City of Karlsruhe 3D building model (CC BY 4.0), LGL-BW aerial photo 2026 (dl-de/by-2-0), OpenStreetMap (ODbL).
