# Data sources and credits

| What | Source | Licence | Credit shown in the app |
|---|---|---|---|
| Building shapes, heights, roofs | 3D building model (LoD2) of the City of Karlsruhe, transparenz.karlsruhe.de | CC BY 4.0 | Buildings: Stadt Karlsruhe |
| Aerial photo, 20 cm | LGL Baden-Württemberg, digital orthophotos | dl-de/by-2-0 | LGL-BW (2026), www.lgl-bw.de, edited |
| Paths, entrances, building numbers, surfaces, lecture halls | OpenStreetMap | ODbL 1.0 | © OpenStreetMap contributors |
| Lecture hall names | Lecture hall index of KIT's public site plan | facts only | - |
| Likely doors | Our own reading of the LGL aerial photo and OpenStreetMap paths; each has a note in `site/data/doors.json` | as the sources above | shown as "likely" |
| 3D library | three.js 0.180, `site/vendor/` | MIT | licence file beside it |
| Photos and videos sent by contributors | People who took them, see CONTRIBUTING.md | CC BY 4.0 | name or handle, if wanted |
| Look of the InformatiKOM forecourt | Street photos by ZX Streetview on Panoramax, 10 Sep 2024 | CC BY-SA 4.0 | used as visual reference only; no photo is part of the app |

Notes:

- `site/places/campus/nav.json` and `area.json` (walkable ground, outline, ways around buildings) are derived from OpenStreetMap and are shared under ODbL.
- Trees are read from the aerial photo (crown detection), not surveyed.
- Fronts marked "approximate" in the code are not based on photos: Audimax, Mensa hall, all plain buildings.
- Coordinates: metres, x east, z south, origin 49.01189 N, 8.41638 E, projected with EPSG:25832.
