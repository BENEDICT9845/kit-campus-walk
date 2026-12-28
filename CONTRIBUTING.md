# Contributing

The goal: a student types a building or room and finds the right door the first time. Anything that makes that more true is welcome. Most of it needs no code.

All you need is a free GitHub account. Pick a form (or open the **Issues** tab and choose **New issue**):

| I want to … | Form | Time |
|---|---|---|
| say where a door is | [I know a door](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=door.yml) | 2 minutes |
| send a photo or a short video | [My photo or video](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=photo.yml) | 5 minutes |
| suggest a use, a game or a feature | [An idea](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=idea.yml) | 5 minutes |
| report a wrong place, or a spot where I got stuck | [Something on the map is wrong](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=wrong-place.yml) | 2 minutes |
| report that it is slow on my phone | [Slow or broken on my device](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=slow.yml) | 2 minutes |

## Send your own photos or videos

They are used to draw a building front, or to find its door. They are looked at while drawing and do not become part of the app.

1. **Pick a building.** Buildings without a known door help most. In the app's search list they are marked "Door not known yet".
2. **Take 3 photos** from places that are open to everyone: the main door from about 4 m away, the whole front straight on, and one from further away that shows what stands next to it. In daylight, phone held level.
   **Or take one video** of 10 to 20 seconds: walk slowly along the front and stop at the door.
3. **Check them.** No faces and no number plates. If someone is in the picture, take it again or crop it.
4. **Open the form ["My photo or video"](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=photo.yml)**, write the building number, and drag the files into the box. Each file can be up to 10 MB. Photos: JPG or PNG. Videos: MP4, MOV or WebM.
5. **Tick the two boxes**: you took them yourself, and you share them under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), which means others may use them if they name you. Tell us the name or handle to credit.

Issues are public. Phone photos can contain the place and time they were taken, so remove that first if you do not want to share it (a screenshot of the photo is enough).

Please do not send pictures from Google Maps, Street View, KIT's website or other people. We cannot use them.

## Suggest a new use

The campus, the walking and the routes are a base that other things can be built on. For example a first-week tour, a hunt for ten landmarks, step-free routes, or the way to a certain lecture before it starts.

1. Look through the existing ideas ([issues with the label `idea`](https://github.com/BENEDICT9845/kit-campus-walk/labels/idea)). If yours is there, add a thumbs up or a comment.
2. If not, open the form **["An idea"](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=idea.yml)** and answer three questions: who is it for, what do they do step by step, and what would they need that is not there yet.
3. Say whether you want to build it, help with it, or leave it to others. All three are fine.

Ideas that keep the app fast on phones and need no account or personal data are the easiest to add.

## Correct the data yourself

These files are plain text, and no rebuild is needed. You can do it all on the GitHub website:

1. Open the file for editing: [doors](https://github.com/BENEDICT9845/kit-campus-walk/edit/main/site/data/doors.json), [lecture halls](https://github.com/BENEDICT9845/kit-campus-walk/edit/main/site/data/halls.json) or [looks](https://github.com/BENEDICT9845/kit-campus-walk/edit/main/site/looks.js). GitHub offers to make your own copy of the project ("fork"). Say yes.
2. Change the line and press **Commit changes**, then **Propose changes**.
3. Press **Create pull request** and say how you know it is right.

Nothing can break: your change goes live only after it was checked.

### A door: `site/data/doors.json`

```json
"30.21": { "lat": 49.01234, "lon": 8.41123, "kind": "confirmed", "note": "Glass doors on the east side.", "by": "your name or handle" }
```

- `lat`, `lon`: the spot where you stand in front of the door, about 3 m outside. On openstreetmap.org, right-click the spot and choose "Show address" to get both numbers.
- `kind`: `confirmed` if you were there or it is mapped, `likely` if you have a good reason, `near` if the door is unknown and this is a good place to stop.
- Today 74 of 167 places are confirmed, 36 are likely and 57 are near.

Even better: also add the entrance to OpenStreetMap (`entrance=main` on the building outline). Then everyone benefits.

### A look for the walking person: `site/looks.js`

Copy one of the blocks, give it a new `id` and change hair, clothes and colours. The first lines of the file list the possible values.

### A lecture hall: `site/data/halls.json`

Building number, then the names students actually use. They become search words.

### A missing building or a wrong name: `data/buildings.json`

Number, name, search words and outline of buildings that OpenStreetMap does not list with a number of their own, and corrections with the reason for each. Then run `python3 tools/buildings.py && python3 tools/campus_fronts.py && python3 tools/centre.py && python3 wide/ground.py && python3 tools/sizes.py`. If you would rather not, open an issue; that helps just as much.

A check runs on every pull request and tells you if a comma is missing or a point lies inside a building or outside the campus.

## What happens to your pull request

1. Automatic tests run: the data files, the download size, every route, three screen sizes and how smooth it is. For new contributors the maintainer starts them by hand, so this can take a day or two.
2. The maintainer reads the change and may ask something. Every change needs their approval; nobody else can change the main version.
3. After the merge it goes live with the next update of the website. Updates are collected, so that can take a while.

## Code

Fork the project, make a branch, change it, and open a pull request against `main`. Small ones are easiest to say yes to. For something big, open [an idea](https://github.com/BENEDICT9845/kit-campus-walk/issues/new?template=idea.yml) first.

- No build step and nothing to install: plain ES modules under `site/`. Start with `cd site && python3 -m http.server 8000`.
- One draw call per kind of thing. Everything shares the light and shadow code in `engine/shade.js`.
- Most building fronts are one line in `data/campus_fronts.json`: wall colour, kind of windows, storeys, roof. Change it, run `python3 tools/campus_fronts.py && python3 tools/sizes.py`, and look. Please name the photo or map entry in "source". Entries with `"likely": true` are estimates that no open photo confirms: correct them first, and remove that mark when you have seen the building. A few special fronts are small blocks in `site/places/informatikom/city.js` (search for "Audimax"). Hand-built parts live in their own file, like `site/places/campus/centre.js`.
- Before you send a change, run `python3 tools/check_data.py` and `python3 test/test_ui.py` (install once: `pip install playwright numpy && playwright install chromium`). The tests also run on your pull request, so sending it without them is fine. The limits in README.md must still pass.
- The start screen shows the InformatiKOM as it looks in the app. If you change that view, run `python3 tools/start_pictures.py`. While loading, animate only `transform` and `opacity` there.
- Spread work over frames. If something has to be built, sorted or uploaded while the visitor walks, do a small piece per frame, and check it with `python3 tools/smooth.py`.
- If a change can affect speed, say which phone you tried it on. The small grey line at the bottom left shows frames per second and loading time.

## Known rough edges

- `tools/build_core.py` needs `base/campus.json` (tree list of the first prototype) and `aerial.jpg` (600 m aerial tile). Both come from early scripts that are not in this folder yet.
- 13 buildings have a mapped entrance that our 3D model closes off, for example in a yard. They count as "near" for now.
- Routes do not know passages through buildings, step-free ways or opening hours.
- English only.

## Rules

- Your own material or open data only. Nothing from Google Maps or Street View.
- Keep "unofficial" visible. No logos or trademarks, with one exception: the small KIT logo on the visitor's own backpack. It is KIT's protected mark and not part of the open licence (see README).
- Keep the credit of every data source (see DATA.md).
- Code you send is shared under the MIT licence, map data under ODbL, photos and videos under CC BY 4.0.
- Be kind. Everyone here does this in their free time.
