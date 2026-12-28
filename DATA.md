# Data sources and credits

| What | Source | Licence | Credit shown in the app |
|---|---|---|---|
| Building shapes, heights, roofs, on campus and around it | 3D building model (LoD2) of the City of Karlsruhe, transparenz.karlsruhe.de | CC BY 4.0 | Buildings: Stadt Karlsruhe |
| Aerial photo, 20 cm | LGL Baden-Württemberg, digital orthophotos | dl-de/by-2-0 | LGL-BW (2026), www.lgl-bw.de, edited |
| Paths, entrances, building numbers, surfaces, lecture halls | OpenStreetMap | ODbL 1.0 | © OpenStreetMap contributors |
| Lecture hall names, and a check of building numbers and names (`data/buildings.json`) | KIT's public site plan of Campus Süd, September 2025, KIT's interactive campus plan (www.kit.edu/campusplan, December 2026) and pages of the institutes | facts only | - |
| Likely doors | Our own reading of the LGL aerial photo and OpenStreetMap paths; each has a note in `site/data/doors.json` | as the sources above | shown as "likely" |
| 3D library | three.js 0.180, `site/vendor/` | MIT | licence file beside it |
| Photos and videos sent by contributors | People who took them, see CONTRIBUTING.md | CC BY 4.0 | name or handle, if wanted |
| Beyond the campus edge: streets, tram tracks, hedges, walls, lamps, street names, kinds of houses | OpenStreetMap, read on 27 Dec 2026 | ODbL 1.0 | © OpenStreetMap contributors |
| Beyond the campus edge: ground photo, single trees, roof colours | the LGL aerial photo above | dl-de/by-2-0 | as above |
| Wall colours of 180 houses at the edge (`around/fronts.json`) | 360° street photos on Panoramax by its contributors, among them ZXStreetview and enscha | CC BY-SA 4.0 | Wall colours: Panoramax contributors. Only one average colour per house was taken; no photo is part of the app |
| Fronts of the campus buildings (`data/campus_fronts.json`; each building names its source) | Street photos on Panoramax by its contributors, among them ZXStreetview and enscha (CC BY-SA 4.0); photos on Wikimedia Commons (CC BY and CC BY-SA, list below); wall and roof colours and storeys from OpenStreetMap (ODbL); aerial photo of the State of Baden-Württemberg (LGL, dl-de/by-2-0) | see left | Used as visual reference: colours, storeys and kinds of windows were noted by hand. No photo is part of the app |
| Small logo on the visitor's backpack, `site/kit-logo.svg` | Logo of the Karlsruhe Institute of Technology (KIT) | **not open**: KIT's protected mark, not covered by this project's licences, used without affiliation. `BAG_LOGO` in `site/looks.js` switches it off | KIT logo: protected mark of KIT |
| KIT letters in front of the library, `site/places/campus/logo.js` | Shape and colours drawn by hand after photos; length and height from [KIT's press release 091/2025](https://www.kit.edu/kit/english/pi_2025_091_new-kit-photo-point-at-campus-south.php); position from the LGL aerial photo and mapped flag poles, exact to about half a metre. No photo is part of the app | **not open**: they show KIT's protected mark, as above. `LOGO_STRUCTURE` in `site/looks.js` switches them off | KIT logo: protected mark of KIT |
| Look of the InformatiKOM forecourt | Street photos by ZX Streetview on Panoramax, 10 Sep 2024 | CC BY-SA 4.0 | used as visual reference only; no photo is part of the app |

Notes:

- `site/places/campus/nav.json` and `area.json` (walkable ground, outline, ways around buildings) are derived from OpenStreetMap and are shared under ODbL.
- Trees are read from the aerial photo (crown detection), not surveyed.
- The Audimax follows a photo of 2009, the entrance hall of the Studentenhaus and the brick wings of the Mensa one of 2013. No open photo shows these sides, so they are approximate: north side of the Audimax, terrace (south), north and kitchen sides of the Mensa hall, west and north sides of the brick wings. The middle of the campus (`data/centre.json`: trees, low walls; paving in `site/places/campus/centre.js`) was read by eye from the LGL aerial photo. 39 buildings have no open photo. Their fronts are likely, not seen: wall colour, storeys and windows were chosen from the aerial photo (roof, shape, shadow), the height, the use and the buildings next to them. They carry `"likely": true` and the reason under `source` in `data/campus_fronts.json`; please correct them when you know better.
- Buildings 10.88 and 10.89 are much lower in the aerial photo than in the city model; their heights (5 and 9 m to the eaves) were read from the length of the shadows.
- Window counts, stone joints and shades are drawn to a pattern: the kind of window, the storeys and the colours follow the source, not each single window.
- The city model has old or missing heights for the main building, buildings 10.12, 10.23, 10.92 to 10.96 and the new white building on Kaiserstraße. Their heights were measured in street photos (about one metre exact) or taken from OpenStreetMap; see "rebuilt" in `data/campus_fronts.json`.
- Photos on Wikimedia Commons used as visual reference for fronts:
  - [Karlsruhe, Mensa-Studentenhaus -- 2013 -- 5248.jpg](https://commons.wikimedia.org/wiki/File:Karlsruhe,_Mensa-Studentenhaus_--_2013_--_5248.jpg), Dietmar Rabich, CC BY-SA 4.0
  - [Karlsruhe, Mensa-Studentenhaus -- 2013 -- 5250.jpg](https://commons.wikimedia.org/wiki/File:Karlsruhe,_Mensa-Studentenhaus_--_2013_--_5250.jpg), Dietmar Rabich, CC BY-SA 4.0
  - [Uni Karlsruhe (3244449301).jpg](https://commons.wikimedia.org/wiki/File:Uni_Karlsruhe_(3244449301).jpg), Grzegorz Jereczek from Gdańsk, Poland, CC BY-SA 2.0
  - [Uni Karlsruhe (3245277876).jpg](https://commons.wikimedia.org/wiki/File:Uni_Karlsruhe_(3245277876).jpg), Grzegorz Jereczek from Gdańsk, Poland, CC BY-SA 2.0
  - [Mapillary (mathe-hilde) 2026-07-25 12H37M31S000 (1074189305546583 at zwhLmvs4NbW05YUP1cHZad) taken with GoPro HERO9 Black.jpg](https://commons.wikimedia.org/wiki/File:Mapillary_(mathe-hilde)_2026-07-25_12H37M31S000_(1074189305546583_at_zwhLmvs4NbW05YUP1cHZad)_taken_with_GoPro_HERO9_Black.jpg), mathe-hilde, CC BY-SA 4.0
  - [Mapillary (mathe-hilde) 2026-07-25 12H37M39S000 (909686258862804 at zwhLmvs4NbW05YUP1cHZad) taken with GoPro HERO9 Black.jpg](https://commons.wikimedia.org/wiki/File:Mapillary_(mathe-hilde)_2026-07-25_12H37M39S000_(909686258862804_at_zwhLmvs4NbW05YUP1cHZad)_taken_with_GoPro_HERO9_Black.jpg), mathe-hilde, CC BY-SA 4.0
  - [Mapillary (mathe-hilde) 2026-07-25 12H37M59S000 (1369090922091532 at zwhLmvs4NbW05YUP1cHZad) taken with GoPro HERO9 Black.jpg](https://commons.wikimedia.org/wiki/File:Mapillary_(mathe-hilde)_2026-07-25_12H37M59S000_(1369090922091532_at_zwhLmvs4NbW05YUP1cHZad)_taken_with_GoPro_HERO9_Black.jpg), mathe-hilde, CC BY-SA 4.0
  - [Mapillary (mathe-hilde) 2026-07-25 12H38M03S000 (2061079654521017 at zwhLmvs4NbW05YUP1cHZad) taken with GoPro HERO9 Black.jpg](https://commons.wikimedia.org/wiki/File:Mapillary_(mathe-hilde)_2026-07-25_12H38M03S000_(2061079654521017_at_zwhLmvs4NbW05YUP1cHZad)_taken_with_GoPro_HERO9_Black.jpg), mathe-hilde, CC BY-SA 4.0
  - [Mapillary (mathe-hilde) 2026-07-25 12H38M07S000 (904206845495623 at zwhLmvs4NbW05YUP1cHZad) taken with GoPro HERO9 Black.jpg](https://commons.wikimedia.org/wiki/File:Mapillary_(mathe-hilde)_2026-07-25_12H38M07S000_(904206845495623_at_zwhLmvs4NbW05YUP1cHZad)_taken_with_GoPro_HERO9_Black.jpg), mathe-hilde, CC BY-SA 4.0
  - [Mapillary (mathe-hilde) 2026-07-25 12H38M13S000 (1977178516294966 at zwhLmvs4NbW05YUP1cHZad) taken with GoPro HERO9 Black.jpg](https://commons.wikimedia.org/wiki/File:Mapillary_(mathe-hilde)_2026-07-25_12H38M13S000_(1977178516294966_at_zwhLmvs4NbW05YUP1cHZad)_taken_with_GoPro_HERO9_Black.jpg), mathe-hilde, CC BY-SA 4.0
  - [WikiCon13 markscheider 12.JPG](https://commons.wikimedia.org/wiki/File:WikiCon13_markscheider_12.JPG), Markscheider, CC BY-SA 3.0
  - [Karlsruher Institut für Technologie, Bibliothek, 08.2012 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Karlsruher_Institut_f%C3%BCr_Technologie,_Bibliothek,_08.2012_-_panoramio.jpg), David M., CC BY 3.0
  - [Karlsruher Institut für Technologie, Forum, 08.2012 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Karlsruher_Institut_f%C3%BCr_Technologie,_Forum,_08.2012_-_panoramio.jpg), David M., CC BY 3.0
  - [Karlsruher Institut für Technologie, Gebäude 30.45, 08.2012 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Karlsruher_Institut_f%C3%BCr_Technologie,_Geb%C3%A4ude_30.45,_08.2012_-_panoramio.jpg), David M., CC BY 3.0
  - [Karlsruhe, Elektrotechnisches Institut -- 2013 -- 5260.jpg](https://commons.wikimedia.org/wiki/File:Karlsruhe,_Elektrotechnisches_Institut_--_2013_--_5260.jpg), Dietmar Rabich, CC BY-SA 4.0
  - [Karlsruhe, Tribünengebäude -- 2013 -- 5256.jpg](https://commons.wikimedia.org/wiki/File:Karlsruhe,_Trib%C3%BCnengeb%C3%A4ude_--_2013_--_5256.jpg), Dietmar Rabich, CC BY-SA 4.0
  - [Aulabau KIT 20220820 161928.jpg](https://commons.wikimedia.org/wiki/File:Aulabau_KIT_20220820_161928.jpg), Sitacuisses, CC BY-SA 3.0
  - [Altes Bauingenieurgebäude KIT Karlsruhe 20220828 134714.jpg](https://commons.wikimedia.org/wiki/File:Altes_Bauingenieurgeb%C3%A4ude_KIT_Karlsruhe_20220828_134714.jpg), Sitacuisses, CC BY-SA 3.0 de
  - [Egon Eiermann - Versuchskraftwerk Karlsruhe 20220820 164121.jpg](https://commons.wikimedia.org/wiki/File:Egon_Eiermann_-_Versuchskraftwerk_Karlsruhe_20220820_164121.jpg), Sitacuisses, CC BY-SA 3.0 de
  - [Englervilla (Karlsruhe-Innenstadt-Ost).ajb.jpg](https://commons.wikimedia.org/wiki/File:Englervilla_(Karlsruhe-Innenstadt-Ost).ajb.jpg), Ajepbah, CC BY-SA 3.0 de
  - [KIT-Bibliothek Phi1free.jpg](https://commons.wikimedia.org/wiki/File:KIT-Bibliothek_Phi1free.jpg), Phi1free (Diskussion), CC BY-SA 4.0
- Coordinates: metres, x east, z south, origin 49.01189 N, 8.41638 E, projected with EPSG:25832.
- `site/places/campus/around.bin` (everything beyond the campus edge) contains data from OpenStreetMap and is shared under ODbL.
- Of the houses beyond the edge, 171 have a wall colour from a photo or the map. The other 424 have a colour that is typical for the street. Window rows and shop fronts are drawn by kind of house, not copied from photos.
- Parked cars stand where parking is mapped; colours and gaps are made up. Woods outside single surveyed trees are filled in at a natural spacing.
