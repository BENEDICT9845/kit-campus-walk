# KIT Campus Süd in 3D

An open-source 3D campus map and way-finder for Campus Süd (Campus South) of the Karlsruhe Institute of Technology (KIT) in Karlsruhe, Germany. Pick a building or lecture hall, see the way, and walk or cycle it before you go. Runs in a phone browser, with no app and no account.

**Try it: https://kit-walk.netlify.app** · [Build on it](#build-on-it)

[![3D view of the InformatiKOM at KIT Campus Süd with cyclists and trees](site/start/share.jpg)](https://kit-walk.netlify.app)

<p lang="de">Auf Deutsch: ein inoffizieller 3D-Campusplan für den Campus Süd des KIT in Karlsruhe. Gebäude oder Hörsaal suchen, den Weg sehen und im Browser ablaufen. Der Code ist offen, Ideen und Korrekturen sind willkommen, gern auch auf Deutsch.</p>

You can help without writing code: [say where a door is](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=door.yml), [send your own photo or short video](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=photo.yml) or [suggest a use](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=idea.yml). [CONTRIBUTING.md](CONTRIBUTING.md) explains each step.

Unofficial student project. Not affiliated with KIT.

## What it does

- **Search** any numbered building on Campus Süd by number or name ("30.95", "Audimax", "Gerthsen"), and by what is inside: student councils, libraries, cafés, service desks, some institutes ("Fachschaft Physik", "IPEK", "ZSB").
- **"I'm here"**: start from where you stand in the 3D view, from any building, from a spot on the map, or from the phone's location.
- **Route**: distance, walking time, turn-by-turn directions with buildings as landmarks, a band on the ground, a small map and a big map.
- **Preview**: plays the walk and stops in front of the entrance. Short routes are walked, long ones are flown through, so no preview takes much longer than 45 seconds. **To door** jumps straight to the entrance.
- **Honest doors**: the app says whether an entrance is known (teal column), our best guess (amber column), or not known yet (a wide ring; the route ends next to the building).
- **Building signs**: every numbered building has a sign with its number and name at its entrance, readable while walking. The sign of the destination is highlighted.
- **Looking at**: names the building in front of you.
- **Free walking**: lawns, squares and roads are open, not only paths. Where a building or the edge of the campus stops you, the app says what it is and arrows on the ground and on the small map show the open way.
- **Walking person or own eyes**: you see yourself as a person with the camera behind, and a button switches to your own eyes. The last steps to a door are always seen through your own eyes, so nothing hides it. You can choose between six looks; the choice stays on your device.
- **Bicycle**: a button (or B on a keyboard) puts you on a bike, faster than running. It slows down in front of your destination.
- **Campus life**: a few people walk and cycle around you, now and then somebody waves, and pigeons fly off when you come close.

## Build on it

This is meant as a foundation. Take the whole app, or only the part you need. You do not have to ask; the code is under the [MIT licence](LICENSE).

| You want to … | Start here |
|---|---|
| link to a building from your own page | `https://kit-walk.netlify.app/#to=30.95`, or `#from=01.13&to=30.21` for a full route |
| show the walk inside your own page | `<iframe src="https://kit-walk.netlify.app/#to=30.95" allow="geolocation" title="Way to the Audimax"></iframe>` |
| use only the campus data | `site/places/campus/nav.json` (buildings, outlines, paths), `site/data/doors.json` (entrances with coordinates), `site/data/halls.json` (lecture halls) |
| add a tour, a game or another feature | `site/main.js` puts everything together in about 150 lines. `ui.setDest` sets a destination, `walker` moves the visitor, `world.nav` finds routes |
| add or improve a building | one entry in `data/campus_fronts.json`; see [CONTRIBUTING.md](CONTRIBUTING.md#code) |
| make a 3D walk of another campus or town | `site/engine/` contains nothing about KIT. A place is a folder like `site/places/informatikom` that exports `info` and `build()`, and `site/main.js` imports it. The scripts in `wide/` turn OpenStreetMap, an aerial photo and a CityJSON city model into the files it needs; they are written for Campus Süd, so expect to change places and names in them |

Three things to keep in mind: keep the credits of the data ([DATA.md](DATA.md); parts of it have a share-alike licence), take out the KIT logo and letters ([how](#licence)), and give your version its own name.

Built something? [Tell us](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=idea.yml), or send it back as a pull request so that everybody has it.

## Status (28 December 2026)

| Part | State |
|---|---|
| Buildings with a number | 166, all reachable by a route, plus the AStA container. Compared with KIT's public site plan (September 2025), KIT's [interactive campus plan](https://www.kit.edu/campusplan/), OpenStreetMap and the aerial photo |
| Entrances | 74 known, 36 likely (from the aerial photo, a path that ends there or a door mapped nearby), 57 not known yet (the route ends at a good spot next to the building) |
| Routes | 4,676 routes from 28 buildings to all others are tested; none enters a building |
| Walkable ground | 62 hectares inside the campus outline |
| Detailed 3D | InformatiKOM forecourt; the route InformatiKOM → Audimax in simpler detail |
| Building fronts | 120 of the 166 numbered buildings follow open photos or map entries (colours, storeys, kind of windows). 39 have no open photo yet and show a likely front, worked out from the aerial photo and the buildings next to them (`"likely": true` in `data/campus_fronts.json`): here your photos help most |
| Surroundings | About 600 houses beyond the campus edge with real heights and roofs, streets, woods and the palace |
| Campus elements | 565 lamps, 126 benches, 98 bins, 77 bike stands with about 900 parked bikes, picnic tables and flag poles, each where OpenStreetMap has it |
| Edges | Both junctions on the Adenauerring checked against open street photos (footbridge, Durlacher Tor) |
| Size | 2.0 MB in total, 0.9 MB until the first view, at most 83 draw calls and 237,000 triangles in the heaviest views found |
| Tested | Simulated phone only. Not yet on real phones or inside Instagram/LinkedIn |

## Folder layout

```
site/                 everything that is served (static files, no build step)
  index.html          page, styles, start screen
  start/              pictures of the start screen and of the link preview (made by tools/start_pictures.py)
  main.js             start-up and frame loop
  ui.js               search, route card, maps, preview
  engine/             reusable parts: light and shadows, walking, trees, routing, doors, labels, signs
  buildings/          plain list of all buildings and lecture halls, for search engines and for reading (made by tools/pages.py)
  data/               small files people can correct by hand, read by the app directly
    doors.json        where the doors are (confirmed, likely or near)
    halls.json        lecture halls per building
  places/informatikom the hand-built forecourt, the core area, people and birds
  places/campus       whole-campus data (nav.json, area.json, campus.bin, wide.webp, mask.webp) and campus elements (props.js)
  vendor/             three.js, served from here so nothing is loaded from other sites
data/                 small files used when the 3D data is rebuilt
  buildings.json         numbered buildings the map data misses, and corrected names and outlines
  building_styles.json   look of single landmark buildings
  campus_fronts.json     walls, windows and roof of each numbered building, with its source. Easy to edit
  centre.json            trees and low walls in the middle of the campus, corrected by eye from the aerial photo
  removed_buildings.json buildings of the city model that no longer exist
wide/ route/ tools/   scripts that turn open data into the files in site/
around/              the same for what lies beyond the campus edge (around.bin, around.webp, drawn by places/campus/around.js)
test/                 automatic browser tests
```

## Run it

Any static file server works:

```
git clone https://github.com/BENEDICT9845/kit-campus-walk.git
cd kit-campus-walk/site && python3 -m http.server 8000
```

Open `http://localhost:8000`. Add `#to=30.95` to open with a destination, or `#from=01.13&to=30.21` for a full route.

## Rebuild the data

**Doors and lecture halls need no rebuild.** Edit `site/data/doors.json` or `site/data/halls.json`, reload the page, done.

Everything else is only needed when buildings or paths change. Needs Python 3 and `pip install -r requirements.txt`. Run from the project folder, in this order:

1. `python3 wide/fetch.py aerial osm`: aerial photo and map data for the campus
2. `python3 wide/lod.py path/to/archive.zip`: buildings from the city's 3D model (download the CityJSON archive first, see DATA.md)
3. `python3 wide/nav.py`: paths, destinations, doors → `site/places/campus/nav.json`. Then `python3 tools/buildings.py`: adds the buildings and names of `data/buildings.json`. If only that file changed, this and steps 7 to 10 are enough
4. `python3 route/prep.py` then `python3 tools/build_core.py`: detailed core area
5. `python3 wide/world.py`: the rest of the campus. It ends by running `wide/props.py`, which adds lamps, benches and bike stands from the map
6. `python3 around/fetch.py path/to/archive.zip`, then `python3 around/build.py`: houses, streets and woods beyond the campus edge. Run it after step 5, because it takes the houses outside the edge out of `campus.bin`. `python3 around/fronts.py` reads wall colours from new street photos
7. `python3 tools/campus_fronts.py`: gives each campus building its own walls, windows and roof from `data/campus_fronts.json`. Run it after step 5 or 6; to change only a front, steps 7 and 10 are enough, plus step 9 if its outline changes
8. `python3 tools/centre.py`: corrects the trees around Forum, Audimax and Mensa from `data/centre.json`. Run it after step 4
9. `python3 wide/ground.py`: walkable ground, campus outline and ways around buildings → `site/places/campus/area.json`. This step needs only files in this repository, and must come after steps 7 and 8, because it reads the finished walls
10. `python3 tools/sizes.py`: packs the data and writes file sizes for the loading bar

## Test

```
python3 tools/check_data.py     # a second; no installs. Doors, halls and download size
python3 test/test_ui.py         # a few minutes; needs: pip install playwright numpy && playwright install chromium
python3 tools/smooth.py        # half a minute; how even the frames are while running and in a route preview
```

The browser test checks three screen sizes, search, routes to every building on foot, that no route enters a building, the way out if you end up inside one, the preview walk, the campus edge, and the drawing load. All three run by themselves on every pull request. Parts can run side by side: `phone`, `small`, `laptop` and `campus` after `test/test_ui.py`, each with its own `KIT_PORT`.

## Limits we hold ourselves to

- Under 2.4 MB in total; the first view under 1.2 MB
- At most 100 drawing commands and 250,000 triangles per frame
- Even frames come first: no single frame may do more than 1.6 times the usual work, and no shader is built while walking (`tools/smooth.py`)
- 30 frames per second on a low-cost Android phone (not yet measured on a real one)

## Licence

Code: [MIT](LICENSE). You may use, change and share it, also commercially, as long as the licence text stays with it. Data: see [DATA.md](DATA.md). Each source keeps its own licence and credit.

The small logo on the walking person's backpack (`site/kit-logo.svg`) is a protected mark of the Karlsruhe Institute of Technology. It is **not** covered by the MIT licence and is used without affiliation with or endorsement by KIT. If you reuse this project, take it out: set `BAG_LOGO` in `site/looks.js` to `''` or delete the file, and the backpack is plain. The same goes for the KIT letters in front of the library (`site/places/campus/logo.js`): set `LOGO_STRUCTURE` to `false` in the same file.
