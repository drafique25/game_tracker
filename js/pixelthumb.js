// Generated pixel-art placeholder thumbnails, seeded by title so each game
// always gets the same picture. Returned as a data URL so it drops into <img>.

const cache = new Map();

function hashStr(s) {
  let h = 2166136261;
  for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 92x43 ≈ Steam header ratio (460x215) at 1/5 scale; CSS upscales it pixelated.
export function pixelThumb(title = '?', w = 92, h = 43) {
  if (cache.has(title)) return cache.get(title);
  const r = mulberry32(hashStr(title));
  const hue = Math.floor(r() * 360);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');

  // sky bands
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = `hsl(${hue} 55% ${6 + i * 4}%)`;
    g.fillRect(0, Math.floor((i * h) / bands), w, Math.ceil(h / bands) + 1);
  }
  // stars
  for (let i = 0; i < 45; i++) {
    g.globalAlpha = 0.35 + r() * 0.65;
    g.fillStyle = r() < 0.3 ? `hsl(${(hue + 180) % 360} 90% 75%)` : '#fff';
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h * 0.6), 1, 1);
  }
  g.globalAlpha = 1;
  // moon / sun
  if (r() < 0.6) {
    const mx = Math.floor(r() * (w - 10)) + 3, my = 3 + Math.floor(r() * 6);
    g.fillStyle = `hsl(${(hue + 60) % 360} 80% 80%)`;
    g.fillRect(mx + 1, my, 3, 5); g.fillRect(mx, my + 1, 5, 3);
  }
  // two layers of hills
  for (const [lum, lo, hi] of [[16, 0.45, 0.7], [9, 0.62, 0.85]]) {
    let y = h * (lo + (hi - lo) * r());
    g.fillStyle = `hsl(${(hue + 30) % 360} 45% ${lum}%)`;
    for (let x = 0; x < w; x++) {
      y += Math.floor(r() * 3) - 1;
      y = Math.max(h * lo, Math.min(h * hi, y));
      g.fillRect(x, Math.floor(y), 1, h);
    }
  }
  // mirrored 8x8 sprite
  const sw = 8, sh = 8, px = 3;
  const sx = Math.floor(w / 2 - (sw * px) / 2);
  const sy = Math.floor(h / 2 - (sh * px) / 2) - 2;
  const col = `hsl(${(hue + 150) % 360} 90% 60%)`;
  const col2 = `hsl(${(hue + 150) % 360} 95% 82%)`;
  g.fillStyle = 'rgba(0,0,0,.55)';
  g.fillRect(sx + 2, sy + sh * px + 1, sw * px - 4, 2); // shadow
  for (let yy = 0; yy < sh; yy++) {
    for (let xx = 0; xx < sw / 2; xx++) {
      if (r() < 0.55) {
        g.fillStyle = r() < 0.2 ? col2 : col;
        g.fillRect(sx + xx * px, sy + yy * px, px, px);
        g.fillRect(sx + (sw - 1 - xx) * px, sy + yy * px, px, px);
      }
    }
  }
  const url = c.toDataURL('image/png');
  cache.set(title, url);
  return url;
}
