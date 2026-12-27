# Data sources and credits

| What | Source | Licence | Credit shown in the app |
|---|---|---|---|
| Building shapes, heights, roofs | 3D building model (LoD2) of the City of Karlsruhe, transparenz.karlsruhe.de | CC BY 4.0 | Buildings: Stadt Karlsruhe |
| Aerial photo, 20 cm | LGL Baden-Württemberg, digital orthophotos | dl-de/by-2-0 | LGL-BW (2026), www.lgl-bw.de, edited |
| Paths, entrances, building numbers, surfaces, lecture halls | OpenStreetMap | ODbL 1.0 | © OpenStreetMap contributors |
| Lecture hall names | Lecture hall index of KIT's public site plan | facts only | - |
| Look of the InformatiKOM forecourt | Street photos by ZX Streetview on Panoramax, 10 Sep 2024 | CC BY-SA 4.0 | used as visual reference only; no photo is part of the app |

Notes:

- `site/places/campus/nav.json` is derived from OpenStreetMap and is shared under ODbL.
- Trees are read from the aerial photo (crown detection), not surveyed.
- Fronts marked "approximate" in the code are not based on photos: Audimax, Mensa hall, all plain buildings.
- Coordinates: metres, x east, z south, origin 49.01189 N, 8.41638 E, projected with EPSG:25832.
