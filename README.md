# KIT Campus Süd way-finder

Pick a building, see the way, and walk it in 3D before you go. Runs in a phone browser, with no app and no account.

Unofficial student project. Not affiliated with KIT. No KIT logo is used.

## What it does

- **Search** any numbered building on Campus Süd by number or name ("30.95", "Audimax", "Gerthsen").
- **"I'm here"**: start from where you stand in the 3D view, from any building, from a spot on the map, or from the phone's location.
- **Route**: distance, walking time, turn-by-turn directions with buildings as landmarks, a band on the ground, a small map and a big map.
- **Preview**: plays the walk and stops in front of the entrance. Short routes are walked, long ones are flown through, so no preview takes much longer than 45 seconds. **To door** jumps straight to the entrance.
- **Building signs**: every numbered building has a sign with its number and name at its entrance, readable while walking. The sign of the destination is highlighted.
- **Looking at**: names the building in front of you.
- **Free walking**: roads can be crossed anywhere. Where the mapped campus ends, a hatched bar and a low bank of mist show that the world stops there.

## Status (27 December 2026)

| Part | State |
|---|---|
| Buildings with a number | 142, all reachable by a route |
| Entrances | 70 known from map data, 72 not confirmed (route ends at the nearest side) |
| Detailed 3D | InformatiKOM forecourt; the route InformatiKOM → Audimax in simpler detail |
| Rest of campus | Correct shapes and paths, plain fronts. 680 buildings along the paths are drawn: 617 from the city's 3D model, 63 as plain blocks from the map outline with estimated height. About 300 surrounding buildings as plain blocks |
| Campus elements | 565 lamps, 126 benches, 98 bins, 77 bike stands with about 900 parked bikes, picnic tables and flag poles, each where OpenStreetMap has it |
| Edges | Both junctions on the Adenauerring checked against open street photos (footbridge, Durlacher Tor) |
| Size | 2.9 MB in total, at most 76 draw calls and 188,000 triangles in the tests |
| Tested | Simulated phone only. Not yet on real phones or inside Instagram/LinkedIn |

## Folder layout

```
site/                 everything that is served (static files, no build step)
  index.html          page, styles, start screen
  main.js             start-up and frame loop
  ui.js               search, route card, maps, preview
  engine/             reusable parts: light and shadows, walking, trees, routing, labels, signs
  places/informatikom the hand-built forecourt and the core area
  places/campus       whole-campus data (nav.json, campus.bin, wide.webp, mask.webp) and campus elements (props.js)
data/                 small files people can correct by hand
  doors.json          confirmed entrances (latitude, longitude)
  halls.json          lecture halls per building
  building_styles.json   look of single landmark buildings
  removed_buildings.json buildings of the city model that no longer exist
wide/ route/ tools/   scripts that turn open data into the files in site/
test/                 automatic browser tests
```

## Run it

Any static file server works:

```
cd site && python3 -m http.server 8000
```

Open `http://localhost:8000`. Add `#to=30.95` to open with a destination, or `#from=01.13&to=30.21` for a full route.

## Rebuild the data

Needs Python 3 with numpy, scipy, shapely, pyproj, pillow and mapbox_earcut. Run from the project folder, in this order:

1. `python3 wide/fetch.py aerial osm`: aerial photo and map data for the campus
2. `python3 wide/lod.py`: buildings from the city's 3D model (download the CityJSON archive first, see DATA.md)
3. `python3 wide/nav.py`: paths, destinations, doors → `site/places/campus/nav.json`
4. `python3 route/prep.py` then `python3 tools/build_core.py`: detailed core area
5. `python3 wide/world.py`: the rest of the campus. It ends by running `wide/props.py`, which adds lamps, benches and bike stands from the map
6. `python3 tools/sizes.py`: writes file sizes for the loading bar

After changing `data/doors.json` or `data/halls.json`, only steps 3 and 6 are needed.

The scripts still contain a few paths from the first workspace (marked in CONTRIBUTING.md). Cleaning them up is an open task.

## Test

```
python3 test/test_ui.py
```

It checks three screen sizes, search, routing to every building, the preview walk, walls, and the drawing load.

## Limits we hold ourselves to

- Under 3 MB in total; the first view under 1.2 MB
- At most 100 drawing commands and 250,000 triangles per frame
- 30 frames per second on a low-cost Android phone (not yet measured on a real one)

## Licence

Code: MIT (to be confirmed by the project owner). Data: see DATA.md. Each source keeps its own licence and credit.
