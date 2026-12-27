// The panel where visitors choose their look from looks.js. The choice stays on this device.
import { LOOKS } from './looks.js';

const KEY = 'kit-look', $ = (id) => document.getElementById(id);
export function savedLook() { let id; try { id = localStorage.getItem(KEY); } catch (e) { /* storage is off */ } return LOOKS.find((l) => l.id === id) || LOOKS[0]; }

// small drawing of a look for its button
const picture = (l) => {
  const long = l.hair === 'long' || l.hair === 'headscarf', r = l.hair === 'curly' ? 10 : 8.5, w = l.body === 'man' ? 1.5 : 0, arm = l.top === 'tshirt' ? l.skin : l.topC;
  return `<svg width="44" height="60" viewBox="0 0 44 60" aria-hidden="true">${l.bag === 'backpack' ? `<rect x="${11 - w}" y="21" width="${22 + w * 2}" height="20" rx="5" fill="${l.bagC}"/>` : ''}<path d="M16 37h12l-1 21h-4.300L22 43l-.7 15H17z" fill="${l.legC}"/>
<path d="M${13.5 - w} 26l-3 13M${30.5 + w} 26l3 13" stroke="${arm}" stroke-width="4.500" stroke-linecap="round"/><path d="M${14 - w} 23q8-4 ${16 + w * 2} 0l-1.500 17h-${13 + w * 2}z" fill="${l.topC}"/>
<circle cx="22" cy="11" r="${r}" fill="${l.hairC}"/>${long ? `<rect x="13.500" y="11" width="17" height="11" rx="3" fill="${l.hairC}"/>` : ''}${l.hair === 'ponytail' ? `<path d="M29 8q6 4 3 12" stroke="${l.hairC}" stroke-width="3.500" fill="none" stroke-linecap="round"/>` : ''}<ellipse cx="22" cy="13" rx="5.800" ry="7" fill="${l.skin}"/></svg>`;
};

export function createLook({ look, onChange, onClose }) {
  const box = $('look'), list = $('lookList');
  const mark = () => { for (const b of list.children) b.setAttribute('aria-checked', b.dataset.id === look.id); };
  for (const l of LOOKS) {
    const b = document.createElement('button'); b.dataset.id = l.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', l.name); b.title = l.name; b.innerHTML = picture(l);
    b.onclick = () => { look = l; try { localStorage.setItem(KEY, l.id); } catch (e) { /* not kept */ } mark(); onChange(l); };
    list.append(b);
  }
  mark(); $('lookOk').onclick = () => close();
  const open = () => { box.hidden = false; $('hud').classList.add('looking'); };
  const close = () => { if (box.hidden) return; box.hidden = true; $('hud').classList.remove('looking'); onClose(); };
  return { open, close, get isOpen() { return !box.hidden; } };
}
