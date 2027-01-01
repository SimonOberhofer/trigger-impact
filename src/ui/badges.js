// The three classes: what stands for a colour everywhere, in the menus, on the HUD and on the shoulder of a soldier. Each has an outline
// of its own, so that nobody needs to see the colour, and an animal for the class. Plain path strings on a 24 x 24 grid, no page needed.

/** the plate behind every perk of a colour: one stroke of the logo, a lens, a shield */
export const SHAPE = {
  red: 'M7.6 1.400H23.300L16.400 22.600H.7z',
  blue: 'M6.300 1.800h11.400L23.600 12l-5.900 10.200H6.300L.4 12z',
  green: 'M12 .600L22.200 4v9.200L12 23.400 1.800 13.200V4z'
};
/** the animal of the class as [left side in the light, right side in the shade, what is dark in it]: a bull, an owl, a stag */
export const CREST = {
  red: [
    'M12 6.800L8.600 7.800 5.600 6.900 3.900 2.200 1 7.100l1.600 4.400 4.100 1.400 1.100 5L10 22h2z',
    'M12 6.800l3.400 1 3-.9 1.700-4.700L23 7.100l-1.600 4.400-4.100 1.400-1.100 5L14 22h-2z',
    'M7.700 11.300l3 1.600-.5 1.500-2-.5zM16.300 11.300l-3 1.600.5 1.500 2-.5zM9.800 18.100l1.500.5v1.500l-1.200-.6zM14.200 18.100l-1.500.5v1.500l1.200-.6z'
  ],
  blue: [
    'M12 6.200L9 4.800 2.300 1.500l1 6L1.800 12l2.400 6 4.300 3.700L12 23.200z',
    'M12 6.200l3-1.400 6.700-3.300-1 6 1.500 4.500-2.400 6-4.300 3.700-3.500 1.500z',
    'M4.700 8.600l3.800-.7 2.600 2.300v3l-2 2.300H6.300l-2-2.700zM19.300 8.600l-3.800-.7-2.600 2.300v3l2 2.300h2.800l2-2.700zM12 14.800l1.400 1.900L12 19.700l-1.400-3z'
  ],
  green: [
    'M12 10.500H9.900L8.700 8 5.300 7.200 3.800 5.400 4.400 1 2.600 2.800 2.300 4.200.7 2.600 1 5.800l2.500 3.100 3.700 1.300.7 1.600-4.300-.3 2.300 2.700 2.400.3L9.900 20l2.100 3.200z',
    'M12 10.500h2.100L15.300 8l3.400-.8 1.500-1.800L19.600 1l1.800 1.800.3 1.400 1.600-1.600-.3 3.200-2.500 3.100-3.700 1.300-.7 1.600 4.300-.3-2.300 2.700-2.400.3-1.600 5.500-2.100 3.200z',
    'M9.400 14.200l1.800 1-.3 1-1.100-.4zM14.600 14.200l-1.800 1 .3 1 1.100-.4zM10.700 19.800h2.600L12 21.700z'
  ]
};
/** the plate of a colour with something on it: d, a path on the same grid */
const plate = (col, inner, cls) =>
  `<svg class="${cls}" data-col="${col}" viewBox="0 0 24 24" aria-hidden="true"><path class="pl" d="${SHAPE[col]}"/>${inner}</svg>`;
/** a perk on the plate of its colour; path: of its icon */
export const badge = (col, path, cls = '') =>
  plate(col, `<path class="sy" fill-rule="evenodd" transform="translate(5.400 5.400) scale(.55)" d="${path}"/>`, `badge ${cls}`);
/** the emblem of a class */
export const crest = (col, cls = '') => {
  const [light, shade, dark] = CREST[col];
  return plate(
    col,
    `<g transform="translate(12 12.200) scale(.66) translate(-12 -12)"><path class="li" d="${light}"/><path class="sh" d="${shade}"/><path class="da" d="${dark}"/></g>`,
    `crest ${cls}`
  );
};
