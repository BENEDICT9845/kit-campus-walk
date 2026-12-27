// Audimax (30.95): the flat canopy on slanted steel beams along the Forum side, which the city
// model does not contain. Position and size are read from the aerial photo; height and
// details are estimates until someone adds photos of the front.
import * as T from 'three';
import { Builder, hex } from '../../engine/geom.js';
import { solidMaterial } from '../../engine/shade.js';

export function buildAudimax() {
  const B = new Builder(), steel = hex('#8f979b'), dark = hex('#5a6266'), top = [0.56, 0.61, 0.63, 1], under = [0.74, 0.76, 0.76, 0.8];
  const x0 = -81, x1 = -27.4, zw = -71.9, zo = -65.6, h = 4.75;
  // roof slab, a little thicker at the wall
  B.box((x0 + x1) / 2, h + 0.1, (zw + zo) / 2, x1 - x0, 0.2, zw - zo < 0 ? zo - zw : zw - zo, top, 0, 1, top);
  B.quad([x0, h, zo], [x1, h, zo], [x1, h, zw], [x0, h, zw], under);                    // underside
  const posts = [];
  for (let i = 0; i < 7; i++) {
    const x = x0 + 3.2 + i * 8.0; if (x > x1 - 1) break;
    B.cyl(x, 0, zo + 0.35, h, 0.085, 0.085, 8, steel, 0); posts.push([x, zo + 0.35, 0.12]);
    // slanted beam from the top of the wall down to the post head
    B.tube([x, h + 1.25, zw], [x, h - 0.02, zo + 0.35], 0.11, 0.08, 6, dark);
    B.box(x, h - 0.16, (zw + zo) / 2, 0.14, 0.3, zo - zw, dark);
  }
  B.box((x0 + x1) / 2, h - 0.12, zo + 0.02, x1 - x0, 0.34, 0.1, dark);                 // front edge beam
  const m = new T.Mesh(B.build(), solidMaterial({ side: T.DoubleSide })); m.name = 'audimax-canopy'; m.frustumCulled = false;
  return { mesh: m, posts };
}
