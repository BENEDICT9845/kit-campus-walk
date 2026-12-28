# Changelog

## 0.9.1 (not live yet)

- Easier to find: the page title and description name Karlsruhe and 3D, and there are a sitemap and a plain list of all buildings and lecture halls at `/buildings/`, linked from the info button.
- The README explains how to build on the project.

## 0.9 (28 December 2026)

- The app opens with the camera behind you as a walking person. The button with the eye switches to your own eyes, as before for the last steps to a door.

## 0.8.1 (28 December 2026)

- A short loss of connection while loading no longer stops the app: files are asked for again, and if that fails too, a button offers to try again.

## 0.8 (28 December 2026)

- The KIT letters in front of the library, which stand there since December 2025: the teal fan, K, I and T on their grey base, 5.4 m long and 2 m high. A few people have their picture taken with them. `LOGO_STRUCTURE` in `site/looks.js` switches both off.

## 0.7 (28 December 2026)

- Your walking person carries a black roll-top backpack with a small KIT logo, which one line in `site/looks.js` switches off. The other people carry ordinary backpacks with zips and pockets, without any symbol.
- Getting on and off the bicycle is a short movement instead of a sudden switch, and the bicycle keeps the direction you were moving in.

## 0.6 (28 December 2026)

- Compared with KIT's interactive campus plan: 30.80 added, 01.90 has its full size, the entrance hall belongs to 01.12.
- 19 more entrances. The signs of the Studentenhaus, Chemie-Turm III and others now stand at the entrance and no longer on another side.
- The last 48 plain buildings have a front: 9 follow open photos, 39 are likely ones worked out from the aerial photo and their neighbours, and are marked as such in the data. 10.88 and 10.89 are as low as they really are.
- Search also finds what is inside a building: student councils, libraries, cafés, service desks and some institutes.
- New start screen: a sharp picture of the campus instead of a blurred one, rendered from the app itself, with a phone and a computer version.
- While the campus loads you see how to walk and look around, for touch or for mouse and keyboard, and how far loading is. The bar no longer jumps back.
- Sources and credits moved behind an info button, on the start screen and next to the small map. "Not affiliated with KIT" and OpenStreetMap stay visible on the first view.
- A link to the site now shows a preview picture, title and description in messengers and social networks.

## 0.5 (28 December 2026)

- A button shows you as a walking person; the app still opens in your own eyes.
- Smooth on phones: shadows, tree detail and the wider campus are now prepared in small pieces over many frames. Before, a long route preview redrew all shadows 144 times, each time in a single frame. Trees dissolve between detail levels instead of jumping. Shadows fade over when they are renewed.
- Beyond the campus edge you now see where you are: 595 real houses with their heights and roofs, the palace, streets with tram tracks and kerbs, parked cars, street name signs, hedges, and the woods as woods. The mist at the edge is only knee-high.
- The campus buildings look like themselves: red sandstone for the main building on Kaiserstraße, yellow brick, white bands, glass towers. 111 of the 165 numbered buildings follow open photos or map entries; 48 have no open source and stay plain on purpose.
- The middle of the campus was compared with the aerial photo and open photos, and corrected: the Audimax (white drum, glass foyer, high canopy that you can walk under, revolving doors), the entrance of the Studentenhaus with its lettering, the ochre brick wings of the Mensa, the containers on the Forum, the sculpture "Triade".
- Forum: the open lawn has no invented trees any more; red paving at the chemistry towers, the white stone grid at the Altes Stadion, low concrete walls, bike stands and white globe lamps are where they really are.
- Corrected heights: the main building (3 storeys), the mechanical engineering tower (31 m instead of 5 m), the new white building next to it, and the low halls behind them.
- Lawns and groves on the Schlossplatz are green instead of paved.
- Distant trees are flat pictures of the 3D trees, so most views draw fewer triangles than before.
- Lecture halls are also found by the short form on timetables, such as HS 37. Long names no longer reach into the next sign.
- The small grey line also shows the longest wait between two pictures.
- People look like people: smooth bodies, clothes, hair and faces, and a walk and run that follow human joint movement. This goes for passers-by and cyclists too.
- "Change look": six looks for your walking person. More can be added in `site/looks.js`. The choice stays on your device.
- A bicycle: 25 km/h, pedals, leans into turns and slows down in front of the destination. Routes by bike avoid steps where they can, and times are for riding. On a phone, pull the stick far out to run.
- Now and then somebody who comes towards you waves. Pigeons on the ground fly off when you come close.
- Shadows are prepared in slightly smaller pieces, so frames stay as even as before with more trees in view.
- Every building number compared with KIT's public site plan: 23 missing buildings added (among them 20.20, 20.21 SCC, 10.22, 40.32 Rudolf-Plank-Hörsaal, 30.79 RoofKIT and the student houses 20.50 to 20.54), and the AStA container on the Forum. InformatiKOM 1 shows its number 50.19. Outdated names corrected.
- Search finds every lecture hall by its official name, and also SCC, AStA, AKK, Studienberatung, Zoologie and Botanik.
- Signs no longer stand on top of each other (10.70 and 10.86, 10.82 and 10.83), and more routes end right at their building.
- The Multifunktionshalle on the sports ground is drawn.
- Fixed: windows flickered on some walls (40.04, 40.15, 50.26 and others).
- Fixed: `wide/ground.py` treated buildings with their own fronts as open ground when it was run again.
- Fixed: backpacks and bodies of people passing close by were torn into spikes.

## 0.4 (27 December 2026): open ground and honest doors

- Routes no longer lead into buildings. If you do end up inside one, the app puts you back outside.
- Lawns, squares and yards are walkable. The "map ends here" message appears only at the real edge of the campus, which is now one continuous line around it.
- When something is in the way, the app names it, and arrows on the ground and on the small map show the open way.
- Doors are shown as known, likely or not known yet. 15 likely doors were read from the aerial photo. Unknown ones end at a corner or junction next to the building.
- People walking and cycling, in 5 draw calls.
- Smaller download: 1.9 MB instead of 2.9 MB. No files are loaded from other sites any more.
- `doors.json` and `halls.json` moved to `site/data/` and work without a rebuild.
- Contribution guide, issue forms and automatic checks. Licence confirmed: MIT.

## 0.3 (27 December 2026): first complete prototype

- A sign with number and name at the entrance of each of the 142 numbered buildings; the destination's sign is highlighted.
- Preview speed follows the length of the route (at most about 45 seconds); new "To door" button.
- Lamps, benches, bins, bike stands with parked bikes, picnic tables and flag poles from OpenStreetMap.
- Roads can be crossed anywhere.
- The end of the mapped campus is shown with a hatched bar and low mist.
- Both Adenauerring junctions compared with open street photos: footbridge, road surface and landmark buildings at Durlacher Tor.

## 0.2: whole campus

- 142 destinations with routes, search, From/To, phone location, small and big map, preview.
- Buildings from the city's 3D model plus map outlines, trees read from the aerial photo.

## 0.1: InformatiKOM forecourt

- One finished view as the visual reference for everything else.
