# Contributing

The goal: a student types a building or room and finds the right door the first time. Anything that makes that more true is welcome.

## The easiest contributions (no code)

### 1. Confirm a door

72 buildings have no confirmed entrance yet. If you know one:

1. Stand about 4 m in front of the door, or find that spot on a map.
2. Add an entry to `data/doors.json`:

```json
"30.21": { "lat": 49.01234, "lon": 8.41123, "note": "Main doors on the east side, towards Engesserstraße.", "by": "your name or handle" }
```

Even better: add the entrance to OpenStreetMap (`entrance=main` on the building outline). Then everyone benefits, and the next data rebuild picks it up.

### 2. Add a lecture hall name

`data/halls.json` maps building numbers to hall names. Add what students actually call the room.

### 3. Report something wrong

Open an issue with the building number, what you expected and what the app showed. A photo of the real place helps most.

## Photos of building fronts

Most fronts outside the first route are plain. To make one real we need photos you took yourself and are willing to share under CC BY 4.0: each side straight on, the main entrance, and one from further away. No faces or number plates.

## Code

- No build step. Plain ES modules under `site/`.
- One draw call per kind of thing; everything shares the light and shadow code in `engine/shade.js`.
- A building front is a small block in `site/places/informatikom/city.js` (search for "Mensa extension" as an example). Hand-built parts live in their own file, like `site/places/campus/audimax.js`.
- Run `python3 test/test_ui.py` before you send a change. The limits in README.md must still pass.

## Known rough edges

- `wide/lod.py`, `tools/kit.py` and `tools/build_core.py` contain absolute paths from the first workspace.
- `tools/build_core.py` needs `base/campus.json` (tree list of the first prototype) and `aerial.jpg` (600 m aerial tile); both are produced by early scripts that are not yet in this folder.
- Routes ignore passages through buildings, stairs-free preferences and opening hours.
- English only.

## Rules

- Open data only. Nothing copied from Google Maps or Street View.
- No KIT logo. Keep "unofficial" visible.
- Keep credits for every data source (see DATA.md).
