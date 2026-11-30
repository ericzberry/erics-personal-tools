// The pause screen's landscape: a sky, a sun or moon that climbs as the wait runs down, and
// ridgelines drawn fresh from a seed, so no two pauses look alike.
(function (root) {
  const W = 1600;
  const H = 900;
  const NS = 'http://www.w3.org/2000/svg';

  // sky runs top to bottom; ridges run far to near. ink is the colour the words are set in.
  const PALETTES = [
    { name: 'dawn', ink: 'light', sky: ['#171a47', '#4b3a7d', '#c96a8c', '#ffae7a', '#ffe2ad'], body: '#fff3d1', glow: '#ffc98a', far: '#9a6f9b', near: '#18122e', stars: 0.25 },
    { name: 'dusk', ink: 'light', sky: ['#0d1233', '#33286a', '#96416f', '#ee8a5e', '#ffc98f'], body: '#ffd9a6', glow: '#ff9d6b', far: '#7a4c7c', near: '#120d27', stars: 0.4 },
    { name: 'night', ink: 'light', sky: ['#04071a', '#0a1338', '#182a5c', '#2b457f'], body: '#f1f4ff', glow: '#9fb6ff', far: '#253a6b', near: '#03050e', stars: 1, moon: true },
    { name: 'bluehour', ink: 'light', sky: ['#081a2b', '#0f3b55', '#2a7787', '#93cdbf'], body: '#ecfff7', glow: '#a9efe0', far: '#2f7280', near: '#051219', stars: 0.5, trees: true },
    { name: 'fog', ink: 'dark', sky: ['#cfdadd', '#e3eae8', '#f3f1e8', '#fbf6ea'], body: '#ffffff', glow: '#ffffff', far: '#c2cfd0', near: '#33494b', stars: 0, trees: true },
    { name: 'clearing', ink: 'dark', sky: ['#a9d6c8', '#d3ead2', '#f3f1c9', '#fff4d6'], body: '#fffdf0', glow: '#fff1b0', far: '#9cc3ab', near: '#12332b', stars: 0, trees: true },
  ];

  // Small seeded generator (mulberry32): the same seed always draws the same scene.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const ch = (shift) => Math.round(((pa >> shift) & 255) + (((pb >> shift) & 255) - ((pa >> shift) & 255)) * t);
    return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
  }

  // A ridgeline's heights across the width: a few sine waves of random pitch laid over each other.
  function ridge(rand, base, amp) {
    const waves = [1, 2.3, 4.7, 9.1].map((f, i) => ({ f: f * (0.7 + rand() * 0.6), p: rand() * Math.PI * 2, a: amp / (i * 1.6 + 1) }));
    const pts = [];
    for (let x = -20; x <= W + 20; x += 20) {
      const u = (x / W) * Math.PI * 2;
      pts.push([x, base + waves.reduce((y, w) => y + Math.sin(u * w.f + w.p) * w.a, 0)]);
    }
    return pts;
  }

  function el(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    if (parent) parent.append(node);
    return node;
  }

  // Draws into `host` and returns { palette, setProgress(0..1) }.
  function draw(host, seed, paletteIndex) {
    const rand = rng(seed);
    const palette = PALETTES[paletteIndex % PALETTES.length];
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' });
    const defs = el('defs', {}, svg);

    const sky = el('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    palette.sky.forEach((c, i) => el('stop', { offset: i / (palette.sky.length - 1), 'stop-color': c }, sky));
    const glow = el('radialGradient', { id: 'glow' }, defs);
    el('stop', { offset: 0, 'stop-color': palette.glow, 'stop-opacity': 0.75 }, glow);
    el('stop', { offset: 0.35, 'stop-color': palette.glow, 'stop-opacity': 0.22 }, glow);
    el('stop', { offset: 1, 'stop-color': palette.glow, 'stop-opacity': 0 }, glow);
    const blur = el('filter', { id: 'mist', x: '-20%', y: '-80%', width: '140%', height: '260%' }, defs);
    el('feGaussianBlur', { stdDeviation: 28 }, blur);

    el('rect', { width: W, height: H, fill: 'url(#sky)' }, svg);

    if (palette.stars) {
      const stars = el('g', { class: 'stars' }, svg);
      const n = Math.round(150 * palette.stars);
      for (let i = 0; i < n; i += 1) {
        const y = rand() * H * 0.6;
        el('circle', {
          cx: (rand() * W).toFixed(1), cy: y.toFixed(1), r: (0.5 + rand() * 1.3).toFixed(2), fill: '#fff',
          opacity: ((0.25 + rand() * 0.7) * (1 - y / (H * 0.7))).toFixed(2), class: `tw${i % 4}`,
        }, stars);
      }
    }

    // The sun or moon: starts low on the horizon and climbs as the wait runs down.
    const horizon = H * 0.63;
    // To one side or the other, clear of the words in the middle.
    const bodyX = W * (rand() < 0.5 ? 0.17 + rand() * 0.1 : 0.73 + rand() * 0.1);
    const size = palette.moon ? 34 : 46 + rand() * 16;
    const travel = 200 + rand() * 90;
    const body = el('g', { class: 'body' }, svg);
    el('circle', { cx: bodyX, cy: horizon, r: size * 7, fill: 'url(#glow)' }, body);
    const disc = el('circle', { cx: bodyX, cy: horizon, r: size, fill: palette.body }, body);
    if (palette.moon) {
      // A crescent: the disc with a bite cut out of it.
      const mask = el('mask', { id: 'crescent' }, defs);
      el('rect', { width: W, height: H, fill: '#fff' }, mask);
      el('circle', { cx: bodyX + size * 0.46, cy: horizon - size * 0.2, r: size * 0.9, fill: '#000' }, mask);
      disc.setAttribute('mask', 'url(#crescent)');
    }

    const layers = 5;
    for (let i = 0; i < layers; i += 1) {
      const t = i / (layers - 1);
      const base = H * (0.64 + 0.078 * i) + rand() * 14;
      const pts = ridge(rand, base, 34 + 26 * t + rand() * 18);
      const fill = mix(palette.far, palette.near, t ** 1.25);

      // Mist lying in the valley behind each nearer ridge.
      if (i > 0) {
        el('ellipse', {
          cx: W * (0.2 + rand() * 0.6), cy: base - 26, rx: W * (0.35 + rand() * 0.25), ry: 26 + rand() * 16,
          fill: palette.sky[palette.sky.length - 1], opacity: (0.34 - t * 0.16).toFixed(2), filter: 'url(#mist)', class: `drift${i % 2}`,
        }, svg);
      }

      let d = `M${pts[0][0]} ${H + 10}`;
      for (const [x, y] of pts) d += ` L${x} ${y.toFixed(1)}`;
      d += ` L${W + 20} ${H + 10} Z`;
      el('path', { d, fill }, svg);

      // Conifers on the nearer ridges, where a tree would be large enough to make out.
      if (palette.trees && i >= 2) {
        let trees = '';
        const step = 30 - i * 3;
        for (let x = -10 + rand() * step; x < W + 10; x += step * (0.5 + rand())) {
          if (rand() < 0.3) continue;
          const at = pts[Math.max(0, Math.min(pts.length - 1, Math.round((x + 20) / 20)))][1];
          const h = (14 + rand() * 20) * (0.6 + t * 0.9);
          const w = h * 0.2;
          trees += `M${(x - w).toFixed(1)} ${(at + 4).toFixed(1)} L${x.toFixed(1)} ${(at - h).toFixed(1)} L${(x + w).toFixed(1)} ${(at + 4).toFixed(1)} Z`;
        }
        el('path', { d: trees, fill }, svg);
      }
    }

    // The nearest ground darkens toward the bottom edge, under the line of small print.
    const ground = el('linearGradient', { id: 'ground', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': palette.near, 'stop-opacity': 0 }, ground);
    el('stop', { offset: 1, 'stop-color': palette.near, 'stop-opacity': 0.92 }, ground);
    el('rect', { y: H * 0.86, width: W, height: H * 0.14, fill: 'url(#ground)' }, svg);

    host.replaceChildren(svg);
    return {
      palette,
      setProgress(p) {
        const eased = 1 - (1 - Math.min(1, Math.max(0, p))) ** 2;
        body.style.transform = `translateY(${(-30 - travel * eased).toFixed(1)}px)`;
      },
    };
  }

  root.FocusMailScene = { PALETTES, draw, rng, mix };
  if (typeof module === 'object' && module.exports) module.exports = root.FocusMailScene;
})(typeof globalThis !== 'undefined' ? globalThis : self);
