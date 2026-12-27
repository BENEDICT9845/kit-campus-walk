# Data sources and credits

| What | Source | Licence | Credit shown in the app |
|---|---|---|---|
| Building shapes, heights, roofs, on campus and around it | 3D building model (LoD2) of the City of Karlsruhe, transparenz.karlsruhe.de | CC BY 4.0 | Buildings: Stadt Karlsruhe |
| Aerial photo, 20 cm | LGL Baden-Württemberg, digital orthophotos | dl-de/by-2-0 | LGL-BW (2026), www.lgl-bw.de, edited |
| Paths, entrances, building numbers, surfaces, lecture halls | OpenStreetMap | ODbL 1.0 | © OpenStreetMap contributors |
| Lecture hall names | Lecture hall index of KIT's public site plan | facts only | - |
| Likely doors | Our own reading of the LGL aerial photo and OpenStreetMap paths; each has a note in `site/data/doors.json` | as the sources above | shown as "likely" |
| 3D library | three.js 0.180, `site/vendor/` | MIT | licence file beside it |
| Photos and videos sent by contributors | People who took them, see CONTRIBUTING.md | CC BY 4.0 | name or handle, if wanted |
| Beyond the campus edge: streets, tram tracks, hedges, walls, lamps, street names, kinds of houses | OpenStreetMap, read on 27 Dec 2026 | ODbL 1.0 | © OpenStreetMap contributors |
| Beyond the campus edge: ground photo, single trees, roof colours | the LGL aerial photo above | dl-de/by-2-0 | as above |
| Wall colours of 180 houses at the edge (`around/fronts.json`) | 360° street photos on Panoramax by its contributors, among them ZXStreetview and enscha | CC BY-SA 4.0 | Wall colours: Panoramax contributors. Only one average colour per house was taken; no photo is part of the app |
| Look of the InformatiKOM forecourt | Street photos by ZX Streetview on Panoramax, 10 Sep 2024 | CC BY-SA 4.0 | used as visual reference only; no photo is part of the app |

Notes:

- `site/places/campus/nav.json` and `area.json` (walkable ground, outline, ways around buildings) are derived from OpenStreetMap and are shared under ODbL.
- Trees are read from the aerial photo (crown detection), not surveyed.
- Fronts marked "approximate" in the code are not based on photos: Audimax, Mensa hall, all plain buildings.
- Coordinates: metres, x east, z south, origin 49.01189 N, 8.41638 E, projected with EPSG:25832.
- `site/places/campus/around.bin` (everything beyond the campus edge) contains data from OpenStreetMap and is shared under ODbL.
- Of the houses beyond the edge, 171 have a wall colour from a photo or the map. The other 424 have a colour that is typical for the street. Window rows and shop fronts are drawn by kind of house, not copied from photos.
- Parked cars stand where parking is mapped; colours and gaps are made up. Woods outside single surveyed trees are filled in at a natural spacing.
