// The looks a visitor can choose for the walking person. To add one, copy a block, give it a new id and
// change the values. The panel, the 3D figure and the check in test/ pick it up by themselves.
//   body: 'woman' | 'man'      hair: 'short' | 'long' | 'ponytail' | 'curly' | 'headscarf'
//   top:  'hoodie' | 'tshirt' | 'dress'      bag:  'rolltop' | 'backpack' | 'none'
//   colours as #rrggbb: skin, hairC (hair or scarf), topC, legC (trousers), bagC
// Please no logos or trademarks. The first look is the one everybody starts with.
export const LOOKS = [
  { id: 'woman-1', name: 'Woman, green hoodie', body: 'woman', hair: 'ponytail', top: 'hoodie', bag: 'rolltop', skin: '#dfa981', hairC: '#4a2f20', topC: '#1f8f84', legC: '#2a3342', bagC: '#292a2e' },
  { id: 'woman-2', name: 'Woman, red T-shirt', body: 'woman', hair: 'curly', top: 'tshirt', bag: 'rolltop', skin: '#8d5a3b', hairC: '#1d1715', topC: '#a8383f', legC: '#4d6485', bagC: '#292a2e' },
  { id: 'woman-3', name: 'Woman, headscarf', body: 'woman', hair: 'headscarf', top: 'hoodie', bag: 'rolltop', skin: '#dfa981', hairC: '#31517d', topC: '#e6e1d6', legC: '#1f2023', bagC: '#292a2e' },
  { id: 'man-1', name: 'Man, blue hoodie', body: 'man', hair: 'short', top: 'hoodie', bag: 'rolltop', skin: '#f3cfb3', hairC: '#8a5a34', topC: '#31517d', legC: '#8b7b63', bagC: '#292a2e' },
  { id: 'man-2', name: 'Man, yellow T-shirt', body: 'man', hair: 'curly', top: 'tshirt', bag: 'rolltop', skin: '#59382a', hairC: '#1d1715', topC: '#d79a2b', legC: '#2a3342', bagC: '#292a2e' },
  { id: 'man-3', name: 'Man, dark hoodie', body: 'man', hair: 'short', top: 'hoodie', bag: 'none', skin: '#bd8259', hairC: '#1d1715', topC: '#23272d', legC: '#4d6485', bagC: '#2b2f36' },
];

// The picture on the visitor's own backpack; the other people carry plain bags. It is KIT's logo: a protected mark
// that is not covered by the MIT licence, used here without affiliation. Set this to '' (or delete the file) and
// the backpack is plain again.
export const BAG_LOGO = './kit-logo.svg';

// The KIT letters in front of the library, which stand there in reality too, and the people who have their picture
// taken with them. The same protected mark: set this to false and both are gone.
export const LOGO_STRUCTURE = true;
