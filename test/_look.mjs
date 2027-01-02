// Shared by the tests that look at pages: what overlaps, is cut off, leaves the screen or does not stand in the middle.
/** runs in the page: every visible piece of text, picture and field; two of them may only meet if one contains the other */
export const look = () => {
  const out = [],
    W = innerWidth,
    H = innerHeight,
    items = [];
  const clip = (el, r) => {
    // what a scrolling or cutting parent leaves of it
    for (let q = el; q && q !== document.body; q = q.parentElement) {
      const c = getComputedStyle(q);
      if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
      const b = q.getBoundingClientRect();
      r = { left: Math.max(r.left, b.left), top: Math.max(r.top, b.top), right: Math.min(r.right, b.right), bottom: Math.min(r.bottom, b.bottom) };
    }
    return r;
  };
  /** the canvas of the headline is wider than its letters: as far as something is drawn */
  const inked = (el, r) => {
    const { width: w, height: h } = el,
      { data } = el.getContext('2d').getImageData(0, 0, w, h);
    let last = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 20) last = Math.max(last, ((i - 3) / 4) % w);
    return new DOMRect(r.left, r.top, (r.width * last) / w, r.height);
  };
  const scrolls = el => {
    for (let q = el.parentElement; q; q = q.parentElement)
      if (/auto|scroll/.test(getComputedStyle(q).overflow) && (q.scrollHeight > q.clientHeight + 1 || q.scrollWidth > q.clientWidth + 1)) return true;
    return false;
  };
  for (const el of document.querySelectorAll('body *')) {
    if (/^(STYLE|SCRIPT|OPTION|path|SPAN)$/.test(el.tagName) && !el.textContent.trim()) continue;
    if (
      el.closest('#loadS, #click, #mapB, #shade, #gl, #ov, .honour canvas') ||
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue;
    let opacity = 1;
    for (let q = el; q; q = q.parentElement) opacity *= getComputedStyle(q).opacity;
    if (opacity < 0.05) continue;
    const text = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()),
      solid = /^(IMG|svg|INPUT|SELECT|CANVAS)$/.test(el.tagName);
    if (!text.length && !solid) continue;
    let r = el.getBoundingClientRect();
    if (text.length) {
      const range = document.createRange();
      range.setStartBefore(text[0]);
      range.setEndAfter(text.at(-1));
      r = range.getBoundingClientRect();
    }
    if (el.id === 'title') r = inked(el, r);
    if (r.width < 1 || r.height < 1) continue;
    const c = clip(el, r),
      name = `${el.closest('[id]')?.id}/${el.tagName.toLowerCase()} "${(el.alt || el.value || el.textContent || '').trim().slice(0, 24)}"`;
    if (c.right - c.left < 1 || c.bottom - c.top < 1) continue;
    const cut = getComputedStyle(el).textOverflow === 'ellipsis' || scrolls(el);
    if (!cut && (r.right - c.right > 1.5 || c.left - r.left > 1.5 || r.bottom - c.bottom > 3 || c.top - r.top > 3)) out.push(`cut off: ${name}`);
    if (c.left < -1 || c.top < -3 || c.right > W + 1 || c.bottom > H + 1) out.push(`off the screen: ${name}`);
    items.push({ el, r: c, name, whole: c.bottom - c.top > r.height - 0.5 });
  }
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i],
        b = items[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (b.el.matches('.map i') && a.el === b.el.parentElement.querySelector('img')) continue; // the mark of a map lies on its picture, on a ground of its own
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left),
        h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1.5 && h > 3.5) out.push(`overlap ${Math.round(w)}x${Math.round(h)}: ${a.name} and ${b.name}`);
    }
  // the icon of a slot in the HUD stands in its middle, and the key right below it
  for (const i of document.querySelectorAll('#hud :is(.ab, .st .plate) .ic')) {
    const r = i.getBoundingClientRect(),
      tile = i.closest('.ab, .plate'),
      q = tile.getBoundingClientRect(),
      k = tile.matches('.ab') && tile.querySelector('kbd')?.getBoundingClientRect(),
      mid = b => b.x + b.width / 2,
      x = mid(r) - mid(q),
      aside = k ? mid(k) - mid(r) : 0,
      name = i.closest('[id]').id;
    if (r.width && Math.abs(x) > q.width * 0.05) out.push(`icon not in the middle by ${x.toFixed(1)}: ${name}`);
    if (r.width && k?.width && (Math.abs(aside) > 1 || k.top < r.bottom)) out.push(`key not below the icon, aside by ${aside.toFixed(1)}: ${name}`);
  }
  // the text of a button or a strip stands in its middle: every slanted box with a single line and nothing else in it
  const lines = new Map();
  for (const { el, r, whole } of items) {
    if (!whole || /^(IMG|svg|CANVAS)$/.test(el.tagName)) continue;
    let q = el;
    while (q && getComputedStyle(q).clipPath === 'none') q = q.parentElement;
    // along the foot of the profile strip runs the bar of the level, so its text stands a little higher
    if (q && q.id !== 'bAcc' && !q.querySelector('img, kbd')) lines.set(q, [...(lines.get(q) || []), r]);
  }
  for (const [q, L] of lines) {
    const b = q.getBoundingClientRect(),
      size = parseFloat(getComputedStyle(q).fontSize),
      top = Math.min(...L.map(r => r.top)),
      bottom = Math.max(...L.map(r => r.bottom)),
      off = (top + bottom - b.top - b.bottom) / 2;
    if (b.height < size * 3.2 && bottom - top < Math.max(...L.map(r => r.bottom - r.top)) * 1.3 && Math.abs(off) > 1.1)
      out.push(`not in the middle by ${off.toFixed(1)}: ${q.id || q.className} "${q.textContent.trim().slice(0, 24)}"`);
  }
  for (const s of document.querySelectorAll('#menu section:not([hidden])'))
    if (s.scrollHeight > s.clientHeight + 1) out.push(`note: ${s.id} scrolls by ${s.scrollHeight - s.clientHeight}`);
  return out;
};
