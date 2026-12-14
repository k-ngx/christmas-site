(() => {
  'use strict';

  // =========================================================================
  // Special Answers & Wishes Configuration
  // Add more special answers or edit wishes right here!
  // Keys are matched case-insensitively after trimming.
  // =========================================================================
  const DEFAULT_WISH = 'Chúc cậu một mùa Giáng Sinh an lành và thật nhiều niềm vui!';

  const SPECIAL_PROFILES = {
    km: {
      displayName: 'Đăng',
      wish: 'Chúc cậu Giáng Sinh ngày càng béo, có nhiều pizza để ăn',
      presentPreset: 'km'
    }
  };

  // =========================================================================
  // DOM Elements
  // =========================================================================
  const entryScreen = document.getElementById('entry-screen');
  const entryForm = document.getElementById('entry-form');
  const entryInput = document.getElementById('entry-input');

  const sceneRoot = document.getElementById('scene-root');
  const canvas = document.getElementById('ascii-canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const dedicationSr = document.getElementById('dedication-sr');

  const btnReplay = document.getElementById('btn-replay');
  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');
  const bgMusic = document.getElementById('bg-music');

  let isMuted = false;

  function playMusicFromStart() {
    if (!bgMusic) return;
    bgMusic.currentTime = 0;
    bgMusic.muted = isMuted;
    const p = bgMusic.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Safely ignore if christmas.mp3 hasn't been added yet or blocked
      });
    }
  }

  let currentName = '';
  let currentWish = DEFAULT_WISH;
  let currentPreset = 'default';
  let started = false;

  // =========================================================================
  // Deterministic PRNG & Math Helpers
  // =========================================================================
  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeOutBack = (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const x = clamp(t, 0, 1) - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  };

  // =========================================================================
  // 3D Scene Constants & Full-Screen Zoomed-In Perspective
  // =========================================================================
  const PITCH = 0.27; // ~15.5 deg downward tilt
  const COS_PITCH = Math.cos(PITCH);
  const SIN_PITCH = Math.sin(PITCH);
  const CAM_DIST = 6.2;
  const LOOK_Y = 1.48;

  const GROUND_RADIUS = 2.28;
  const TREE_Y_MIN = 0.30;
  const TREE_Y_MAX = 2.94;
  const TREE_HEIGHT = TREE_Y_MAX - TREE_Y_MIN;
  const STAR_Y = TREE_Y_MAX + 0.19;

  const LIGHT_DIR = (() => {
    const lx = 0.40, ly = 0.68, lz = 0.62;
    const len = Math.hypot(lx, ly, lz);
    return { x: lx / len, y: ly / len, z: lz / len };
  })();

  // Staged animation timeline (seconds)
  const T_GROUND_START = 0.0;
  const T_GROUND_END = 1.25;

  const T_TRUNK_START = 0.70;
  const T_TRUNK_END = 1.45;

  const T_TREE_START = 0.95;
  const T_TREE_END = 3.85;

  const T_GARLAND_START = 3.95;
  const T_GARLAND_END = 6.25;

  const T_DECOR_START = 6.35;
  const T_DECOR_END = 8.35;

  const T_STAR_START = 7.45;
  const T_STAR_END = 8.85;

  const T_PRESENTS_START = 8.9;
  const T_PRESENTS_END = 11.15;

  const T_TEXT_SHOW = 11.25;

  // =========================================================================
  // Full, Lush Sculpted Pine Tree Surface Function
  // =========================================================================
  function getPineRadius(t, theta) {
    const baseCone = 1.46 * Math.pow(1 - t, 0.86);
    const numTiers = 6.5;
    const tierPos = (t * numTiers) % 1;
    const tierWave = 0.78 + 0.26 * (1 - Math.pow(tierPos, 0.74));
    const tierIndex = Math.floor(t * numTiers);
    const lobes = 8 + (tierIndex % 3);
    const lobeFactor = 1 + 0.08 * Math.cos(theta * lobes + tierIndex * 1.4);
    return Math.max(0.015, baseCone * tierWave * lobeFactor);
  }

  // =========================================================================
  // Ultra-Detailed 3D Point Clouds
  // =========================================================================
  const rng = createRng(20261225);

  // 1. Big, Ultra-Dense White Round Snow Ground
  const groundPoints = [];
  {
    const rings = 84;
    for (let ri = 0; ri <= rings; ri++) {
      const rNorm = ri / rings;
      const r = rNorm * GROUND_RADIUS;
      const count = ri === 0 ? 1 : Math.max(20, Math.round(r * 145));
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2 + ri * 0.21;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        const y = 0.055 * (1 - rNorm * rNorm) + (rng() - 0.5) * 0.008;
        groundPoints.push({
          x, y, z,
          rNorm,
          isEdge: false,
          isRim: rNorm > 0.94,
          sparklePhase: rng() * Math.PI * 2,
          jitter: rng()
        });
      }
    }
    const rimSteps = 6;
    const rimCount = 300;
    for (let s = 1; s <= rimSteps; s++) {
      const y = -0.018 * s;
      const r = GROUND_RADIUS * (1 - s * 0.0035);
      for (let i = 0; i < rimCount; i++) {
        const theta = (i / rimCount) * Math.PI * 2;
        groundPoints.push({
          x: Math.cos(theta) * r,
          y,
          z: Math.sin(theta) * r,
          rNorm: 1.0,
          isEdge: true,
          isRim: false,
          sparklePhase: 0,
          jitter: s / rimSteps
        });
      }
    }
  }

  // 2. Dense Tree Trunk
  const trunkPoints = [];
  {
    const layers = 36;
    const radial = 42;
    for (let li = 0; li <= layers; li++) {
      const t = li / layers;
      const y = lerp(0.02, 0.56, t);
      const r = lerp(0.22, 0.15, t);
      for (let i = 0; i < radial; i++) {
        const theta = (i / radial) * Math.PI * 2;
        const nx = Math.cos(theta);
        const nz = Math.sin(theta);
        trunkPoints.push({
          x: nx * r,
          y,
          z: nz * r,
          nx, ny: 0.1, nz,
          t
        });
      }
    }
  }

  // 3. Ultra-Detailed Solid Pine Tree Foliage
  const treePoints = [];
  {
    const layers = 205;
    for (let li = 0; li <= layers; li++) {
      const t = li / layers;
      const y = TREE_Y_MIN + t * TREE_HEIGHT;
      const approxR = 1.46 * Math.pow(1 - t, 0.86);
      const count = Math.max(16, Math.round(approxR * 195));
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2 + li * 0.17;
        const rSurface = getPineRadius(t, theta);
        const depthScale = 0.88 + rng() * 0.13;
        const r = rSurface * depthScale;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        const nx = Math.cos(theta) * 0.88;
        const ny = 0.47;
        const nz = Math.sin(theta) * 0.88;
        const tierPos = (t * 6.5) % 1;
        const isFrostTip = tierPos < 0.09 && depthScale > 0.985 && rng() < 0.22;
        treePoints.push({
          x, y, z,
          nx, ny, nz,
          t,
          isInner: false,
          isFrostTip,
          variant: rng()
        });
      }
      const coreR = approxR * 0.72;
      const coreCount = Math.max(10, Math.round(coreR * 105));
      for (let i = 0; i < coreCount; i++) {
        const theta = (i / coreCount) * Math.PI * 2 + li * 0.29;
        treePoints.push({
          x: Math.cos(theta) * coreR,
          y,
          z: Math.sin(theta) * coreR,
          nx: Math.cos(theta),
          ny: 0.2,
          nz: Math.sin(theta),
          t,
          isInner: true,
          isFrostTip: false,
          variant: rng()
        });
      }
    }
  }

  // 4. Bold 5-Strand Crimson & Gold Wrapping Garland
  const garlandPoints = [];
  {
    const samples = 820;
    const turns = 4.6;
    const offsets = [-0.038, -0.019, 0, 0.019, 0.038];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const t = lerp(0.03, 0.94, u);
      const theta = u * turns * Math.PI * 2;
      const sag = Math.sin(u * turns * 6 * Math.PI) * 0.016;
      const baseY = TREE_Y_MIN + t * TREE_HEIGHT + sag;
      const r = getPineRadius(t, theta) + 0.074;
      const cx = Math.cos(theta) * r;
      const cz = Math.sin(theta) * r;

      for (let oi = 0; oi < offsets.length; oi++) {
        const band = Math.abs(oi - 2);
        garlandPoints.push({
          x: cx,
          y: baseY + offsets[oi],
          z: cz,
          u,
          band,
          phase: u * 34
        });
      }
    }
  }

  // 5. Twinkling Fairy Lights & Ultra-Detailed 3D Spherical Baubles
  const lightPalette = [
    '#fef08a', '#ff5c7c', '#60efff', '#ffd166', '#c084fc', '#ffffff'
  ];

  const baublePalette = [
    { dark: '#831843', main: '#ec4899', hi: '#fbcfe8' },
    { dark: '#1e3a8a', main: '#3b82f6', hi: '#bfdbfe' },
    { dark: '#581c87', main: '#a855f7', hi: '#e9d5ff' },
    { dark: '#92400e', main: '#f59e0b', hi: '#fef08a' },
    { dark: '#991b1b', main: '#ef4444', hi: '#fecaca' },
    { dark: '#155e75', main: '#06b6d4', hi: '#cffafe' }
  ];

  const fairyLights = [];
  {
    const count = 185;
    for (let i = 0; i < count; i++) {
      const t = 0.04 + Math.pow(rng(), 0.78) * 0.90;
      const theta = rng() * Math.PI * 2;
      const r = getPineRadius(t, theta) + 0.068;
      const y = TREE_Y_MIN + t * TREE_HEIGHT;
      fairyLights.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        color: lightPalette[i % lightPalette.length],
        phase: rng() * Math.PI * 2,
        speed: 2.2 + rng() * 3.0,
        appearAt: lerp(T_DECOR_START, T_DECOR_END - 0.3, rng())
      });
    }
  }

  const sphereOffsets = [];
  {
    const latSteps = 10;
    for (let li = 0; li <= latSteps; li++) {
      const phi = (li / latSteps) * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const lonSteps = li === 0 || li === latSteps ? 1 : Math.max(5, Math.round(sinP * 20));
      for (let lj = 0; lj < lonSteps; lj++) {
        const th = (lj / lonSteps) * Math.PI * 2;
        sphereOffsets.push({
          nx: sinP * Math.cos(th),
          ny: cosP,
          nz: sinP * Math.sin(th)
        });
      }
    }
  }

  const baubles = [];
  {
    const count = 32;
    for (let i = 0; i < count; i++) {
      const t = 0.07 + (i / count) * 0.78 + (rng() - 0.5) * 0.025;
      const theta = i * 2.39996 + rng() * 0.22;
      const clampedT = clamp(t, 0.05, 0.89);
      const radius = 0.112 + (1 - clampedT) * 0.032;
      const r = getPineRadius(clampedT, theta) + radius * 0.76;
      const y = TREE_Y_MIN + clampedT * TREE_HEIGHT;
      const palette = baublePalette[i % baublePalette.length];
      baubles.push({
        cx: Math.cos(theta) * r,
        cy: y,
        cz: Math.sin(theta) * r,
        radius,
        dark: palette.dark,
        main: palette.main,
        hi: palette.hi,
        appearAt: lerp(T_DECOR_START + 0.12, T_DECOR_END, i / count)
      });
    }
  }

  // 6. Sculptural High-Detail 3D Golden Star on Top
  const starPoints = [];
  {
    const numPoints = 5;
    const outerR = 0.27;
    const innerR = 0.12;
    const gridN = 26;

    function isInsideStar2D(px, py) {
      const r = Math.hypot(px, py);
      if (r < 0.02) return true;
      let angle = Math.atan2(py, px) - Math.PI / 2;
      if (angle < 0) angle += Math.PI * 2;
      const sector = (Math.PI * 2) / numPoints;
      const local = (angle % sector) / sector;
      const tri = local < 0.5 ? local * 2 : (1 - local) * 2;
      const maxR = lerp(outerR, innerR, tri);
      return r <= maxR;
    }

    for (let iy = -gridN; iy <= gridN; iy++) {
      for (let ix = -gridN; ix <= gridN; ix++) {
        const px = (ix / gridN) * outerR;
        const py = (iy / gridN) * outerR;
        if (!isInsideStar2D(px, py)) continue;
        const dist = Math.hypot(px, py) / outerR;
        const maxZ = (1 - dist * 0.82) * 0.088;
        for (let iz = -2; iz <= 2; iz++) {
          starPoints.push({
            x: px,
            y: STAR_Y + py,
            z: (iz / 2) * maxZ,
            dist
          });
        }
        starPoints.push({
          x: 0,
          y: STAR_Y + py,
          z: px,
          dist
        });
      }
    }
  }

  // =========================================================================
  // 7. Present Builders (Classic Gift Boxes + Custom "km" Presents)
  // =========================================================================
  function isIn5Star(u, v, radius) {
    const r = Math.hypot(u, v);
    if (r < radius * 0.15) return true;
    if (r > radius) return false;
    let a = Math.atan2(v, u) - Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    const sector = (Math.PI * 2) / 5;
    const local = (a % sector) / sector;
    const tri = local < 0.5 ? local * 2 : (1 - local) * 2;
    return r <= lerp(radius, radius * 0.42, tri);
  }

  function buildClassicBox(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const cosR = Math.cos(cfg.rot);
    const sinR = Math.sin(cfg.rot);

    const hw = cfg.w / 2;
    const hd = cfg.d / 2;
    const step = 0.019;
    const ribHalf = 0.058;

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      const rx = lx * cosR - lz * sinR;
      const rz = lx * sinR + lz * cosR;
      const rnx = nx * cosR - nz * sinR;
      const rnz = nx * sinR + nz * cosR;
      pts.push({ lx: rx, ly, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
    };

    for (let x = -hw; x <= hw + 0.001; x += step) {
      for (let y = 0; y <= cfg.h + 0.001; y += step) {
        const isRib = Math.abs(x) < ribHalf;
        const dCol = isRib ? cfg.ribDark : cfg.dark;
        const mCol = isRib ? cfg.ribbon : cfg.box;
        const hCol = isRib ? cfg.ribbon : cfg.hi;
        const ch = isRib ? '#' : '';
        addLocal(x, y, hd, 0, 0, 1, dCol, mCol, hCol, ch);
        addLocal(x, y, -hd, 0, 0, -1, dCol, mCol, hCol, ch);
      }
    }
    for (let z = -hd; z <= hd + 0.001; z += step) {
      for (let y = 0; y <= cfg.h + 0.001; y += step) {
        const isRib = Math.abs(z) < ribHalf;
        const dCol = isRib ? cfg.ribDark : cfg.dark;
        const mCol = isRib ? cfg.ribbon : cfg.box;
        const hCol = isRib ? cfg.ribbon : cfg.hi;
        const ch = isRib ? '#' : '';
        addLocal(hw, y, z, 1, 0, 0, dCol, mCol, hCol, ch);
        addLocal(-hw, y, z, -1, 0, 0, dCol, mCol, hCol, ch);
      }
    }
    for (let x = -hw; x <= hw + 0.001; x += step) {
      for (let z = -hd; z <= hd + 0.001; z += step) {
        const isRib = Math.abs(x) < ribHalf || Math.abs(z) < ribHalf;
        const dCol = isRib ? cfg.ribDark : cfg.dark;
        const mCol = isRib ? cfg.ribbon : cfg.box;
        const hCol = isRib ? cfg.ribbon : cfg.hi;
        const ch = isRib ? '#' : '';
        addLocal(x, cfg.h, z, 0, 1, 0, dCol, mCol, hCol, ch);
      }
    }
    for (let a = 0; a < 32; a++) {
      const th = (a / 32) * Math.PI * 2;
      const loopR = 0.092 * Math.abs(Math.sin(th * 2));
      const bx = Math.cos(th) * loopR;
      const bz = Math.sin(th) * loopR;
      const by = cfg.h + 0.032 + 0.058 * Math.sin((a % 8) / 8 * Math.PI);
      addLocal(bx, by, bz, 0, 1, 0, cfg.ribbon, cfg.ribbon, cfg.ribbon, '*');
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  // Generic painted 3D box builder for custom branded boxes (beer cartons, cigarette packs)
  function buildPaintedBox(cfg, painter, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const cosR = Math.cos(cfg.rot);
    const sinR = Math.sin(cfg.rot);

    const hw = cfg.w / 2;
    const hd = cfg.d / 2;
    const step = 0.017;

    const addLocal = (lx, ly, lz, nx, ny, nz, face, u, v) => {
      const style = painter(face, u, v);
      const rx = lx * cosR - lz * sinR;
      const rz = lx * sinR + lz * cosR;
      const rnx = nx * cosR - nz * sinR;
      const rnz = nx * sinR + nz * cosR;
      pts.push({
        lx: rx,
        ly,
        lz: rz,
        nx: rnx,
        ny,
        nz: rnz,
        dark: style.dark,
        main: style.main,
        hi: style.hi,
        chOverride: style.ch || ''
      });
    };

    // Front & Back
    for (let x = -hw; x <= hw + 0.001; x += step) {
      const u = x / hw; // -1..1
      for (let y = 0; y <= cfg.h + 0.001; y += step) {
        const v = y / cfg.h; // 0..1
        addLocal(x, y, hd, 0, 0, 1, 'front', u, v);
        addLocal(x, y, -hd, 0, 0, -1, 'back', -u, v);
      }
    }
    // Left & Right
    for (let z = -hd; z <= hd + 0.001; z += step) {
      const u = z / hd;
      for (let y = 0; y <= cfg.h + 0.001; y += step) {
        const v = y / cfg.h;
        addLocal(hw, y, z, 1, 0, 0, 'right', u, v);
        addLocal(-hw, y, z, -1, 0, 0, 'left', -u, v);
      }
    }
    // Top
    for (let x = -hw; x <= hw + 0.001; x += step) {
      const u = x / hw;
      for (let z = -hd; z <= hd + 0.001; z += step) {
        const v = (z / hd + 1) * 0.5;
        addLocal(x, cfg.h, z, 0, 1, 0, 'top', u, v);
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  // Sculpted 3D PlayStation 5 Tower (curved white side fins, black core, glowing blue LED strips)
  function buildPS5(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const cosR = Math.cos(cfg.rot);
    const sinR = Math.sin(cfg.rot);

    const h = cfg.h; // ~0.70 tall iconic tower
    const hd = cfg.d / 2; // depth ~0.44
    const step = 0.017;

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      const rx = lx * cosR - lz * sinR;
      const rz = lx * sinR + lz * cosR;
      const rnx = nx * cosR - nz * sinR;
      const rnz = nx * sinR + nz * cosR;
      pts.push({ lx: rx, ly, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
    };

    // Circular dark stand base
    for (let r = 0.04; r <= 0.22; r += 0.03) {
      for (let a = 0; a < 28; a++) {
        const th = (a / 28) * Math.PI * 2;
        addLocal(Math.cos(th) * r, 0.02, Math.sin(th) * r, 0, 1, 0, '#0f172a', '#1e293b', '#334155', '=');
      }
    }

    // Sweeping white outer faceplates (left & right wings flaring slightly outward at top)
    for (let y = 0.03; y <= h; y += step) {
      const v = y / h;
      const flare = 0.028 * Math.pow(v, 2.2);
      const wingX = 0.105 + flare;
      const plateDepth = hd * (0.92 + 0.12 * v);

      for (let z = -plateDepth; z <= plateDepth + 0.001; z += step) {
        // Outer white panels
        addLocal(wingX, y, z, 1, 0.1, 0, '#cbd5e1', '#f1f5f9', '#ffffff', '#');
        addLocal(-wingX, y, z, -1, 0.1, 0, '#cbd5e1', '#f1f5f9', '#ffffff', '#');
      }
      // Subtle disc-drive bulge on lower right plate
      if (v > 0.06 && v < 0.56) {
        const bulge = Math.sin(((v - 0.06) / 0.50) * Math.PI) * 0.032;
        for (let z = -plateDepth * 0.65; z <= plateDepth * 0.65; z += step * 1.4) {
          addLocal(wingX + bulge, y, z, 1, 0, 0, '#cbd5e1', '#e2e8f0', '#ffffff', '%');
        }
      }

      // Glossy jet-black central core + glowing PlayStation Blue LED strips along both edges
      const coreHalfW = 0.072;
      const coreDepth = plateDepth * 0.92;
      for (let x = -coreHalfW; x <= coreHalfW + 0.001; x += step * 0.9) {
        const isLed = Math.abs(Math.abs(x) - coreHalfW) < 0.022 && v > 0.12 && v < 0.95;
        const dCol = isLed ? '#0284c7' : '#020617';
        const mCol = isLed ? '#38bdf8' : '#0f172a';
        const hCol = isLed ? '#bae6fd' : '#334155';
        const ch = isLed ? '|' : '@';
        addLocal(x, y, coreDepth, 0, 0, 1, dCol, mCol, hCol, ch);
        addLocal(x, y, -coreDepth, 0, 0, -1, dCol, mCol, hCol, ch);
      }
    }

    // Top ridge of core + white collar tips
    for (let z = -hd; z <= hd + 0.001; z += step) {
      addLocal(0, h * 0.96, z, 0, 1, 0, '#0284c7', '#38bdf8', '#7dd3fc', '=');
      addLocal(0.132, h, z, 0, 1, 0, '#e2e8f0', '#ffffff', '#ffffff', '#');
      addLocal(-0.132, h, z, 0, 1, 0, '#e2e8f0', '#ffffff', '#ffffff', '#');
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  // Branded face painters for "km" special presents
  function paintHeineken(face, u, v) {
    if (face === 'front' || face === 'back') {
      // Iconic Heineken red star centered
      if (isIn5Star(u, (v - 0.62) * 1.35, 0.34)) {
        return { dark: '#991b1b', main: '#ef4444', hi: '#fca5a5', ch: '@' };
      }
      // Crisp white horizontal label band
      if (v > 0.30 && v < 0.44 && Math.abs(u) < 0.86) {
        return { dark: '#cbd5e1', main: '#f8fafc', hi: '#ffffff', ch: '=' };
      }
      // Silver top/bottom edge trim
      if (v > 0.90 || v < 0.08) {
        return { dark: '#94a3b8', main: '#e2e8f0', hi: '#ffffff' };
      }
    } else if (face === 'top') {
      if (isIn5Star(u, (v - 0.5) * 1.6, 0.36)) {
        return { dark: '#991b1b', main: '#ef4444', hi: '#fca5a5', ch: '@' };
      }
    } else if (v > 0.32 && v < 0.44) {
      return { dark: '#cbd5e1', main: '#f8fafc', hi: '#ffffff', ch: '=' };
    }
    return { dark: '#14532d', main: '#16a34a', hi: '#4ade80' };
  }

  function paintTiger(face, u, v) {
    if (face === 'front' || face === 'back') {
      // Iconic bright orange-gold Tiger sun disc
      const dist = Math.hypot(u * 0.95, (v - 0.58) * 1.35);
      if (dist < 0.34) {
        // Stylized tiger stripe across sun
        if (Math.abs(v - 0.56 - u * 0.12) < 0.045) {
          return { dark: '#1e3a8a', main: '#1d4ed8', hi: '#60a5fa', ch: '#' };
        }
        return { dark: '#c2410c', main: '#f59e0b', hi: '#fef08a', ch: '@' };
      }
      // Crisp white & orange banner stripe underneath
      if (v > 0.22 && v < 0.33 && Math.abs(u) < 0.85) {
        return { dark: '#cbd5e1', main: '#ffffff', hi: '#ffffff', ch: '=' };
      }
      if (v > 0.88 || v < 0.10) {
        return { dark: '#ea580c', main: '#f59e0b', hi: '#fde047' };
      }
    } else if (face === 'top') {
      if (Math.hypot(u, (v - 0.5) * 1.5) < 0.34) {
        return { dark: '#c2410c', main: '#f59e0b', hi: '#fef08a', ch: '@' };
      }
    } else if (v > 0.44 && v < 0.56) {
      return { dark: '#ea580c', main: '#f59e0b', hi: '#fde047', ch: '=' };
    }
    return { dark: '#172554', main: '#1d4ed8', hi: '#60a5fa' };
  }

  function paintBeer333(face, u, v) {
    if (face === 'front' || face === 'back') {
      // Iconic crimson top & bottom borders
      if (v > 0.82 || v < 0.16) {
        return { dark: '#7f1d1d', main: '#dc2626', hi: '#f87171', ch: '#' };
      }
      // Bold gold trim lines
      if ((v > 0.77 && v <= 0.82) || (v >= 0.16 && v < 0.21)) {
        return { dark: '#a16207', main: '#eab308', hi: '#fef08a', ch: '=' };
      }
      // Three bold red "3 3 3" digit emblems across the cream center
      if (v > 0.33 && v < 0.67) {
        const centers = [-0.52, 0.0, 0.52];
        for (let ci = 0; ci < 3; ci++) {
          const du = u - centers[ci];
          if (Math.abs(du) < 0.17) {
            const isTopBar = v > 0.59;
            const isMidBar = v > 0.46 && v < 0.54;
            const isBotBar = v < 0.41;
            const isRightSpine = du > 0.06;
            if (isTopBar || isMidBar || isBotBar || isRightSpine) {
              return { dark: '#991b1b', main: '#ef4444', hi: '#fca5a5', ch: '@' };
            }
          }
        }
      }
    } else if (face === 'top') {
      if (Math.abs(v - 0.5) < 0.20) {
        return { dark: '#991b1b', main: '#dc2626', hi: '#f87171', ch: '#' };
      }
    } else if (v > 0.80 || v < 0.18) {
      return { dark: '#7f1d1d', main: '#dc2626', hi: '#f87171', ch: '#' };
    }
    return { dark: '#cbd5e1', main: '#f8fafc', hi: '#ffffff' };
  }

  function paintSaiGonBac(face, u, v) {
    // Flip-top lid seam across all 4 vertical sides
    if (face !== 'top' && v > 0.69 && v < 0.73) {
      return { dark: '#1e293b', main: '#475569', hi: '#64748b', ch: '-' };
    }
    if (face === 'front' || face === 'back') {
      // Iconic Saigon Bac deep royal blue upper crest + gold accent
      if (v > 0.46 && v <= 0.69 && Math.abs(u) < 0.88) {
        if (Math.abs(v - 0.58) < 0.045 && Math.abs(u) < 0.55) {
          return { dark: '#a16207', main: '#facc15', hi: '#fef08a', ch: '*' };
        }
        return { dark: '#1e3a8a', main: '#2563eb', hi: '#60a5fa', ch: '#' };
      }
      // Subtle metallic blue top accent strip
      if (v > 0.86) {
        return { dark: '#1e40af', main: '#3b82f6', hi: '#93c5fd', ch: '=' };
      }
      // Lower cigarette warning box panel
      if (v > 0.06 && v < 0.28 && Math.abs(u) < 0.84) {
        return { dark: '#0f172a', main: '#334155', hi: '#475569', ch: ':' };
      }
    } else if (face === 'top') {
      return { dark: '#94a3b8', main: '#e2e8f0', hi: '#ffffff', ch: '#' };
    } else if (v > 0.48 && v < 0.66) {
      return { dark: '#1e3a8a', main: '#2563eb', hi: '#60a5fa', ch: '=' };
    }
    // Signature metallic silver body
    return { dark: '#94a3b8', main: '#cbd5e1', hi: '#f8fafc' };
  }

  function paintJetCigarette(face, u, v) {
    // Iconic gold/amber flip-top cap
    if (face === 'top' || v > 0.72) {
      return { dark: '#a16207', main: '#eab308', hi: '#fef08a', ch: '#' };
    }
    if (v > 0.69 && v <= 0.72) {
      return { dark: '#7f1d1d', main: '#dc2626', hi: '#ef4444', ch: '-' };
    }
    if (face === 'front' || face === 'back') {
      // Bold crimson Jet V-chevron / crest in upper-middle
      const chevronY = 0.50 + Math.abs(u) * 0.14;
      if (Math.abs(v - chevronY) < 0.075 && Math.abs(u) < 0.86) {
        return { dark: '#991b1b', main: '#ef4444', hi: '#fca5a5', ch: '@' };
      }
      // Lower warning panel
      if (v > 0.06 && v < 0.27 && Math.abs(u) < 0.84) {
        return { dark: '#0f172a', main: '#334155', hi: '#475569', ch: ':' };
      }
    } else if (v > 0.50 && v < 0.60) {
      return { dark: '#991b1b', main: '#dc2626', hi: '#f87171', ch: '=' };
    }
    // Bright crisp white Jet body
    return { dark: '#cbd5e1', main: '#f8fafc', hi: '#ffffff' };
  }

  function buildPresentsForPreset(preset) {
    if (preset === 'km') {
      const items = [
        // 1. PS5 (front-center-right, tall iconic white/black/blue tower)
        (t) => buildPS5({ angle: 1.25, dist: 1.42, h: 0.70, d: 0.42, rot: -0.22 }, t),
        // 2. Heineken beer box (front-center-left)
        (t) => buildPaintedBox({ angle: 1.98, dist: 1.42, w: 0.56, h: 0.42, d: 0.38, rot: 0.32 }, paintHeineken, t),
        // 3. Sài Gòn Bạc cigarettes (scaled bigger for clear visibility!)
        (t) => buildPaintedBox({ angle: 0.58, dist: 1.48, w: 0.36, h: 0.56, d: 0.20, rot: -0.55 }, paintSaiGonBac, t),
        // 4. Jet cigarettes (scaled bigger for clear visibility!)
        (t) => buildPaintedBox({ angle: 2.68, dist: 1.48, w: 0.36, h: 0.56, d: 0.20, rot: 0.62 }, paintJetCigarette, t),
        // 5. Tiger beer box
        (t) => buildPaintedBox({ angle: 3.45, dist: 1.44, w: 0.56, h: 0.42, d: 0.38, rot: 0.20 }, paintTiger, t),
        // 6. 333 beer box
        (t) => buildPaintedBox({ angle: 5.95, dist: 1.44, w: 0.56, h: 0.42, d: 0.38, rot: -0.18 }, paintBeer333, t),
        // 7. Classic Crimson & Gold Present (kept from initial presents)
        (t) => buildClassicBox({
          angle: 4.30, dist: 1.36, w: 0.48, h: 0.42, d: 0.44, rot: -0.25,
          dark: '#7f1d1d', box: '#dc2626', hi: '#f87171', ribbon: '#fde047', ribDark: '#ca8a04'
        }, t),
        // 8. Classic Purple & Gold Present (kept from initial presents)
        (t) => buildClassicBox({
          angle: 5.15, dist: 1.36, w: 0.46, h: 0.40, d: 0.42, rot: 0.22,
          dark: '#581c87', box: '#9333ea', hi: '#c084fc', ribbon: '#fde047', ribDark: '#ca8a04'
        }, t)
      ];
      return items.map((fn, idx) => fn(lerp(T_PRESENTS_START, T_PRESENTS_END - 0.35, idx / items.length)));
    }

    // Default classic Christmas presents
    const defaultConfigs = [
      { angle: 1.56, dist: 1.15, w: 0.50, h: 0.45, d: 0.46, rot: 0.06, dark: '#7f1d1d', box: '#dc2626', hi: '#f87171', ribbon: '#fde047', ribDark: '#ca8a04' },
      { angle: 2.38, dist: 1.36, w: 0.48, h: 0.40, d: 0.44, rot: 0.34, dark: '#1e3a8a', box: '#2563eb', hi: '#60a5fa', ribbon: '#ef4444', ribDark: '#991b1b' },
      { angle: 0.72, dist: 1.34, w: 0.46, h: 0.44, d: 0.44, rot: -0.28, dark: '#064e3b', box: '#15803d', hi: '#4ade80', ribbon: '#ef4444', ribDark: '#991b1b' },
      { angle: 3.16, dist: 1.42, w: 0.48, h: 0.46, d: 0.42, rot: 0.18, dark: '#78350f', box: '#b45309', hi: '#f59e0b', ribbon: '#fef08a', ribDark: '#d97706' },
      { angle: 6.18, dist: 1.40, w: 0.44, h: 0.38, d: 0.42, rot: -0.15, dark: '#581c87', box: '#9333ea', hi: '#c084fc', ribbon: '#fde047', ribDark: '#ca8a04' },
      { angle: 4.18, dist: 1.30, w: 0.44, h: 0.40, d: 0.42, rot: -0.36, dark: '#155e75', box: '#0891b2', hi: '#22d3ee', ribbon: '#fef08a', ribDark: '#eab308' },
      { angle: 5.18, dist: 1.28, w: 0.46, h: 0.38, d: 0.44, rot: 0.24, dark: '#881337', box: '#e11d48', hi: '#fb7185', ribbon: '#ffffff', ribDark: '#cbd5e1' }
    ];
    return defaultConfigs.map((cfg, idx) =>
      buildClassicBox(cfg, lerp(T_PRESENTS_START, T_PRESENTS_END - 0.35, idx / defaultConfigs.length))
    );
  }

  let presents = [];

  // =========================================================================
  // Floating ASCII Art Dedication ("Gửi [name]") + Small ASCII Wish Paragraph
  // Both rasterized directly into ASCII cells on the canvas!
  // =========================================================================
  const textCanvas = document.createElement('canvas');
  const textCtx = textCanvas.getContext('2d', { willReadFrequently: true });
  let asciiTextCells = [];

  function wrapLines(text, maxWidthPx, fontStr) {
    textCtx.font = fontStr;
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const candidate = current ? `${current} ${words[i]}` : words[i];
      if (textCtx.measureText(candidate).width <= maxWidthPx || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function rasterizeAsciiBlock(lines, pxH, scaleX, gradientColors, yOffsetRows, orderStart, orderSpan, outCells, fontWeight = 700) {
    const fontFamily = "Calibri, 'Segoe UI', Arial, sans-serif";
    const fontStr = `${fontWeight} ${pxH}px ${fontFamily}`;
    textCtx.font = fontStr;

    let maxLineW = 0;
    for (const line of lines) {
      maxLineW = Math.max(maxLineW, textCtx.measureText(line).width);
    }

    const lineStep = Math.ceil(pxH * 1.38);
    const padX = 3;
    const padY = 3;
    const w = Math.max(8, Math.ceil(maxLineW * scaleX) + padX * 2);
    const h = Math.max(8, lineStep * lines.length + padY * 2);

    textCanvas.width = w;
    textCanvas.height = h;
    textCtx.clearRect(0, 0, w, h);

    textCtx.save();
    textCtx.scale(scaleX, 1);
    textCtx.font = fontStr;
    textCtx.textBaseline = 'middle';
    textCtx.textAlign = 'center';
    textCtx.fillStyle = '#ffffff';
    for (let li = 0; li < lines.length; li++) {
      const ly = padY + lineStep * (li + 0.5);
      textCtx.fillText(lines[li], (w / scaleX) * 0.5, ly);
    }
    textCtx.restore();

    const img = textCtx.getImageData(0, 0, w, h).data;
    const litMask = new Uint8Array(w * h);
    const alphaGrid = new Uint8Array(w * h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = img[(y * w + x) * 4 + 3];
        if (a > 62) {
          litMask[y * w + x] = 1;
          alphaGrid[y * w + x] = a;
        }
      }
    }

    const halfW = Math.floor(w / 2);

    // 1. Halo cells (dark 1-cell border behind letters for crisp legibility over tree)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (litMask[y * w + x]) continue;
        let touchesLit = false;
        for (let oy = -1; oy <= 1 && !touchesLit; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            const ny = y + oy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h && litMask[ny * w + nx]) {
              touchesLit = true;
              break;
            }
          }
        }
        if (touchesLit) {
          outCells.push({
            dx: x - halfW,
            dy: yOffsetRows + y,
            ch: '',
            color: '',
            isHalo: true,
            order: orderStart + (x / w) * orderSpan
          });
        }
      }
    }

    // 2. Lit ASCII characters
    for (let y = 0; y < h; y++) {
      const vNorm = (y % lineStep) / Math.max(1, lineStep - 1);
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (!litMask[idx]) continue;
        const a = alphaGrid[idx];
        let ch;
        if (a > 210) {
          ch = (x + y) % 2 === 0 ? '@' : '#';
        } else if (a > 150) {
          ch = '%';
        } else if (a > 100) {
          ch = '+';
        } else {
          ch = ':';
        }

        const color = vNorm < 0.38
          ? gradientColors[0]
          : (vNorm < 0.70 ? gradientColors[1] : gradientColors[2]);

        outCells.push({
          dx: x - halfW,
          dy: yOffsetRows + y,
          ch,
          color,
          isHalo: false,
          order: orderStart + (x / w) * orderSpan
        });
      }
    }

    return h;
  }

  function rebuildAsciiTexts() {
    if (!currentName) return;
    const headingText = `Gửi ${currentName}`;
    dedicationSr.textContent = `${headingText}. ${currentWish}`;

    const charAspect = cellH / cellW;
    const scaleX = charAspect * 0.90; // Compact horizontal proportion so it doesn't stretch too wide

    // Smaller, clean heading ("Gửi [name]")
    let headPxH = clamp(Math.round(rows * 0.082), 9, 11);
    const fontFamily = "Calibri, 'Segoe UI', Arial, sans-serif";
    textCtx.font = `700 ${headPxH}px ${fontFamily}`;
    const maxHeadCols = Math.floor(cols * 0.62);
    const headMeasured = textCtx.measureText(headingText).width;
    if (headMeasured * scaleX > maxHeadCols && headMeasured > 0) {
      headPxH = Math.max(8, Math.floor(headPxH * (maxHeadCols / (headMeasured * scaleX))));
    }

    // Wish paragraph underneath in lighter yellow (restored readable size)
    const wishPxH = clamp(Math.round(rows * 0.064), 8, 9);
    const maxWishWidthPx = Math.floor((cols * 0.74) / scaleX);
    const wishLines = wrapLines(currentWish, maxWishWidthPx, `700 ${wishPxH}px ${fontFamily}`);

    const cells = [];
    const headH = rasterizeAsciiBlock(
      [headingText],
      headPxH,
      scaleX,
      ['#fffef5', '#fde68a', '#f59e0b'],
      0,
      0.0,
      0.55,
      cells,
      700
    );

    const gapRows = 1;
    const wishH = rasterizeAsciiBlock(
      wishLines,
      wishPxH,
      scaleX,
      ['#fffef7', '#fef9c3', '#fef08a'],
      headH + gapRows,
      0.35,
      0.65,
      cells,
      700
    );

    // Vertically center the combined block around dy = 0
    const totalH = headH + gapRows + wishH;
    const shiftY = Math.floor(totalH / 2);
    for (let i = 0; i < cells.length; i++) {
      cells[i].dy -= shiftY;
    }

    asciiTextCells = cells;
  }

  // =========================================================================
  // Continuous ASCII Snowfall
  // =========================================================================
  const snowChars = ['*', '·', '.', '+', '°'];
  let snowflakes = [];

  function initSnow(c, r) {
    const count = clamp(Math.floor((c * r) / 160), 90, 260);
    snowflakes = [];
    for (let i = 0; i < count; i++) {
      const layer = Math.random();
      snowflakes.push({
        x: Math.random() * c,
        y: Math.random() * r,
        vy: 6.0 + layer * 10.5,
        driftAmp: 1.0 + layer * 2.4,
        driftFreq: 0.6 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        ch: snowChars[Math.floor(Math.random() * snowChars.length)],
        layer
      });
    }
  }

  // =========================================================================
  // Ultra-Fine High-Resolution ASCII Grid & Sparse Active-Cell Buffers
  // =========================================================================
  let cols = 220;
  let rows = 110;
  let cellW = 4.4;
  let cellH = 8;
  let fontSize = 7;
  let dpr = 1;

  let charBuf = [];
  let colorBuf = [];
  let depthBuf = new Float32Array(0);
  let activeFlags = new Uint8Array(0);
  let activeList = new Int32Array(0);
  let activeCount = 0;

  const colorBuckets = new Map();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const minDim = Math.min(width, height);
    fontSize = clamp(Math.round(minDim / 132), 5, 7);
    cellH = Math.round(fontSize * 1.14);
    cellW = fontSize * 0.61;

    cols = Math.max(80, Math.floor(width / cellW));
    rows = Math.max(48, Math.floor(height / cellH));

    const total = cols * rows;
    charBuf = new Array(total);
    colorBuf = new Array(total);
    depthBuf = new Float32Array(total);
    depthBuf.fill(Infinity);
    activeFlags = new Uint8Array(total);
    activeList = new Int32Array(total);
    activeCount = 0;

    initSnow(cols, rows);
    if (started) {
      rebuildAsciiTexts();
    }
  }

  window.addEventListener('resize', resize);

  // =========================================================================
  // Entry Prompt Submission -> Resolve Special Answers & Launch Experience
  // =========================================================================
  let rotAngle = 0;
  let autoSpin = true;
  const spinVelocity = 0.45;
  let isDragging = false;
  let lastPointerX = 0;
  let animTime = 0;
  let lastTs = 0;

  function launchExperience(rawInput) {
    const cleaned = rawInput.trim().slice(0, 40);
    if (!cleaned) return;

    const key = cleaned.toLowerCase();
    const special = SPECIAL_PROFILES[key];

    if (special) {
      currentName = special.displayName;
      currentWish = special.wish;
      currentPreset = special.presentPreset || 'default';
    } else {
      currentName = cleaned;
      currentWish = DEFAULT_WISH;
      currentPreset = 'default';
    }

    presents = buildPresentsForPreset(currentPreset);

    started = true;
    sceneRoot.hidden = false;
    resize();
    rebuildAsciiTexts();

    entryScreen.classList.add('fade-out');
    setTimeout(() => {
      entryScreen.hidden = true;
    }, 680);

    animTime = 0;
    rotAngle = 0;
    playMusicFromStart();
    lastTs = performance.now();
    requestAnimationFrame(frame);
  }

  entryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    launchExperience(entryInput.value);
  });

  // Ensure input is focused on load
  requestAnimationFrame(() => entryInput.focus());

  // =========================================================================
  // Interaction: Drag to spin + Replay / Pause Controls
  // =========================================================================
  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    lastPointerX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastPointerX;
    lastPointerX = e.clientX;
    rotAngle += dx * 0.008;
  });

  const endDrag = () => {
    isDragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  btnReplay.addEventListener('click', () => {
    animTime = 0;
    playMusicFromStart();
  });

  btnMute.addEventListener('click', () => {
    isMuted = !isMuted;
    if (bgMusic) {
      bgMusic.muted = isMuted;
      if (!isMuted && bgMusic.paused && started) {
        const p = bgMusic.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    }
    btnMute.textContent = isMuted ? '🔇 Muted' : '🔊 Sound';
  });

  btnPause.addEventListener('click', () => {
    autoSpin = !autoSpin;
    btnPause.textContent = autoSpin ? '❚❚ Spin' : '▶ Spin';
  });

  // =========================================================================
  // Sparse Buffer Cell Writers & 3D Projection Plotter
  // =========================================================================
  const PINE_RAMP = '.,:;^v*%&#@';
  const TRUNK_RAMP = ':|H#';
  const BOX_RAMP = '.:=%#@';
  const BAUBLE_RAMP = ':+=%#@';

  function setCell(idx, depth, ch, color) {
    if (depth < depthBuf[idx]) {
      if (!activeFlags[idx]) {
        activeFlags[idx] = 1;
        activeList[activeCount++] = idx;
      }
      depthBuf[idx] = depth;
      charBuf[idx] = ch;
      colorBuf[idx] = color;
    }
  }

  function forceCell(idx, ch, color) {
    if (!activeFlags[idx]) {
      activeFlags[idx] = 1;
      activeList[activeCount++] = idx;
    }
    depthBuf[idx] = -100;
    charBuf[idx] = ch;
    colorBuf[idx] = color;
  }

  function plotPoint(x, y, z, ch, color, cosA, sinA, fov, cx, cy, charAspect) {
    const rx = x * cosA - z * sinA;
    const rz = x * sinA + z * cosA;

    const dy = y - LOOK_Y;
    const pz = CAM_DIST - dy * SIN_PITCH - rz * COS_PITCH;
    if (pz <= 0.5) return;

    const py = dy * COS_PITCH - rz * SIN_PITCH;

    const invZ = fov / pz;
    const col = Math.round(cx + rx * invZ * charAspect);
    const row = Math.round(cy - py * invZ);

    if (col < 0 || col >= cols || row < 0 || row >= rows) return;
    setCell(row * cols + col, pz, ch, color);
  }

  // =========================================================================
  // Main 60 FPS Render Loop
  // =========================================================================
  function frame(ts) {
    if (!started) return;

    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    animTime += dt;
    if (autoSpin && !isDragging) {
      rotAngle += spinVelocity * dt;
    }

    for (let i = 0; i < activeCount; i++) {
      const idx = activeList[i];
      depthBuf[idx] = Infinity;
      activeFlags[idx] = 0;
      charBuf[idx] = '';
      colorBuf[idx] = '';
    }
    activeCount = 0;

    const cosA = Math.cos(rotAngle);
    const sinA = Math.sin(rotAngle);

    const charAspect = cellH / cellW;
    const fov = Math.min(rows * 1.07, (cols / charAspect) * 0.98);
    const cx = cols * 0.5;
    const cy = rows * 0.46;

    // -----------------------------------------------------------------------
    // Background Snowflakes (far layer)
    // -----------------------------------------------------------------------
    for (let i = 0; i < snowflakes.length; i++) {
      const s = snowflakes[i];
      s.y += s.vy * dt;
      s.x += Math.sin(animTime * s.driftFreq + s.phase) * s.driftAmp * dt;
      if (s.y >= rows) {
        s.y = -0.5;
        s.x = Math.random() * cols;
      }
      if (s.x < 0) s.x += cols;
      if (s.x >= cols) s.x -= cols;

      if (s.layer < 0.55) {
        const sc = Math.floor(s.x);
        const sr = Math.floor(s.y);
        if (sc >= 0 && sc < cols && sr >= 0 && sr < rows) {
          setCell(
            sr * cols + sc,
            999,
            s.ch,
            s.layer < 0.25 ? 'rgba(186, 230, 253, 0.35)' : 'rgba(226, 232, 240, 0.58)'
          );
        }
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 1A: Big White Round Snow Ground
    // -----------------------------------------------------------------------
    const groundProg = easeOutCubic((animTime - T_GROUND_START) / (T_GROUND_END - T_GROUND_START));
    if (groundProg > 0) {
      for (let i = 0; i < groundPoints.length; i++) {
        const p = groundPoints[i];
        if (p.rNorm > groundProg) continue;

        let ch;
        let color;
        if (p.isEdge) {
          ch = p.jitter > 0.5 ? ':' : '=';
          color = p.jitter > 0.6 ? '#475569' : '#64748b';
        } else {
          const sparkle = Math.sin(animTime * 2.4 + p.sparklePhase);
          if (p.isRim) {
            ch = sparkle > 0.5 ? '*' : '#';
            color = '#f8fafc';
          } else if (sparkle > 0.91) {
            ch = '*';
            color = '#ffffff';
          } else if (p.rNorm < 0.36) {
            ch = p.jitter > 0.55 ? ':' : '+';
            color = '#64748b';
          } else if (p.rNorm < 0.68) {
            ch = p.jitter > 0.65 ? '=' : (p.jitter > 0.3 ? '+' : ':');
            color = '#94a3b8';
          } else if (p.rNorm < 0.88) {
            ch = p.jitter > 0.5 ? '%' : '=';
            color = '#cbd5e1';
          } else {
            ch = p.jitter > 0.45 ? '#' : '@';
            color = '#e2e8f0';
          }
        }

        plotPoint(p.x, p.y, p.z, ch, color, cosA, sinA, fov, cx, cy, charAspect);
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 1B: Tree Trunk
    // -----------------------------------------------------------------------
    const trunkProg = easeOutCubic((animTime - T_TRUNK_START) / (T_TRUNK_END - T_TRUNK_START));
    if (trunkProg > 0) {
      for (let i = 0; i < trunkPoints.length; i++) {
        const p = trunkPoints[i];
        if (p.t > trunkProg) continue;

        const rnx = p.nx * cosA - p.nz * sinA;
        const rnz = p.nx * sinA + p.nz * cosA;
        const lit = clamp(rnx * LIGHT_DIR.x + p.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z, 0, 1);
        const ch = TRUNK_RAMP[Math.min(TRUNK_RAMP.length - 1, Math.floor(lit * TRUNK_RAMP.length))];
        const color = lit > 0.55 ? '#9c6644' : (lit > 0.25 ? '#7c4d30' : '#4a2a16');

        plotPoint(p.x, p.y, p.z, ch, color, cosA, sinA, fov, cx, cy, charAspect);
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 1C: Lush Pine Tree Building Up from Ground
    // -----------------------------------------------------------------------
    const treeProg = easeOutCubic((animTime - T_TREE_START) / (T_TREE_END - T_TREE_START));
    if (treeProg > 0) {
      const building = treeProg < 0.999;
      for (let i = 0; i < treePoints.length; i++) {
        const p = treePoints[i];
        if (p.t > treeProg) continue;

        if (p.isInner) {
          plotPoint(p.x, p.y, p.z, '#', '#052e16', cosA, sinA, fov, cx, cy, charAspect);
          continue;
        }

        const rnx = p.nx * cosA - p.nz * sinA;
        const rnz = p.nx * sinA + p.nz * cosA;
        const ndl = rnx * LIGHT_DIR.x + p.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z;
        const lit = clamp(0.18 + ndl * 0.82, 0.05, 1.0);

        const nearFrontier = building && (treeProg - p.t) < 0.04;
        let ch;
        let color;

        if (nearFrontier) {
          ch = p.variant > 0.45 ? '*' : '^';
          color = '#bbf7d0';
        } else if (p.isFrostTip && lit > 0.45) {
          ch = '*';
          color = '#dcfce7';
        } else {
          const rampIdx = Math.min(PINE_RAMP.length - 1, Math.floor(lit * PINE_RAMP.length));
          ch = PINE_RAMP[rampIdx];
          if (lit > 0.82) {
            color = '#4ade80';
          } else if (lit > 0.64) {
            color = '#22c55e';
          } else if (lit > 0.46) {
            color = '#16a34a';
          } else if (lit > 0.28) {
            color = '#15803d';
          } else {
            color = '#14532d';
          }
        }

        plotPoint(p.x, p.y, p.z, ch, color, cosA, sinA, fov, cx, cy, charAspect);
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 2: Bold Crimson & Gold Line Wrapping Around the Tree
    // -----------------------------------------------------------------------
    const garlandProg = easeOutCubic((animTime - T_GARLAND_START) / (T_GARLAND_END - T_GARLAND_START));
    if (garlandProg > 0) {
      const drawing = garlandProg < 0.999;
      for (let i = 0; i < garlandPoints.length; i++) {
        const p = garlandPoints[i];
        if (p.u > garlandProg) continue;

        const isHead = drawing && (garlandProg - p.u) < 0.025;
        const shimmer = Math.sin(animTime * 3.8 - p.phase);

        let ch;
        let color;
        if (isHead) {
          ch = '*';
          color = '#ffffff';
        } else if (p.band === 0) {
          ch = shimmer > 0.65 ? '*' : '@';
          color = shimmer > 0.78 ? '#fde047' : '#ef4444';
        } else if (p.band === 1) {
          ch = '#';
          color = '#dc2626';
        } else {
          ch = '=';
          color = '#991b1b';
        }

        plotPoint(p.x, p.y, p.z, ch, color, cosA, sinA, fov, cx, cy, charAspect);
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 3A & 3B: Twinkling Fairy Lights & Ultra-Detailed 3D Baubles
    // -----------------------------------------------------------------------
    if (animTime >= T_DECOR_START) {
      for (let i = 0; i < fairyLights.length; i++) {
        const l = fairyLights[i];
        if (animTime < l.appearAt) continue;

        const age = animTime - l.appearAt;
        const pulse = 0.5 + 0.5 * Math.sin(animTime * l.speed + l.phase);
        const isPop = age < 0.25;
        const ch = isPop ? '*' : (pulse > 0.68 ? '*' : (pulse > 0.32 ? '+' : '°'));
        const color = isPop ? '#ffffff' : l.color;

        plotPoint(l.x, l.y, l.z, ch, color, cosA, sinA, fov, cx, cy, charAspect);
      }

      for (let bi = 0; bi < baubles.length; bi++) {
        const b = baubles[bi];
        if (animTime < b.appearAt) continue;

        const age = animTime - b.appearAt;
        const pop = clamp(easeOutBack(age / 0.38), 0.1, 1.08);
        const r = b.radius * pop;

        for (let si = 0; si < sphereOffsets.length; si++) {
          const o = sphereOffsets[si];
          const wx = b.cx + o.nx * r;
          const wy = b.cy + o.ny * r;
          const wz = b.cz + o.nz * r;

          const rnx = o.nx * cosA - o.nz * sinA;
          const rnz = o.nx * sinA + o.nz * cosA;
          const lit = clamp(0.24 + (rnx * LIGHT_DIR.x + o.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z) * 0.76, 0.08, 1);

          const ch = BAUBLE_RAMP[Math.min(BAUBLE_RAMP.length - 1, Math.floor(lit * BAUBLE_RAMP.length))];
          const color = lit > 0.78 ? b.hi : (lit > 0.42 ? b.main : b.dark);

          plotPoint(wx, wy, wz, ch, color, cosA, sinA, fov, cx, cy, charAspect);
        }
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 3C: Sculptural 3D Golden Star on Top
    // -----------------------------------------------------------------------
    if (animTime >= T_STAR_START) {
      const starProg = easeOutBack((animTime - T_STAR_START) / (T_STAR_END - T_STAR_START));
      const starPulse = 0.95 + 0.06 * Math.sin(animTime * 4.2);
      const scale = Math.max(0.05, starProg) * starPulse;

      for (let i = 0; i < starPoints.length; i++) {
        const p = starPoints[i];
        const sx = p.x * scale;
        const sy = STAR_Y + (p.y - STAR_Y) * scale;
        const sz = p.z * scale;

        let ch;
        let color;
        if (p.dist < 0.30) {
          ch = '@';
          color = '#ffffff';
        } else if (p.dist < 0.58) {
          ch = '#';
          color = '#fef08a';
        } else if (p.dist < 0.82) {
          ch = '%';
          color = '#facc15';
        } else {
          ch = '*';
          color = '#ca8a04';
        }

        plotPoint(sx, sy, sz, ch, color, cosA, sinA, fov, cx, cy, charAspect);
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 4: Presents Underneath the Tree (Default or Special "km" Set)
    // -----------------------------------------------------------------------
    if (animTime >= T_PRESENTS_START) {
      for (let pi = 0; pi < presents.length; pi++) {
        const box = presents[pi];
        if (animTime < box.appearAt) continue;

        const age = animTime - box.appearAt;
        const scale = clamp(easeOutBack(age / 0.48), 0.08, 1.05);
        const dropY = (1 - clamp(age / 0.35, 0, 1)) * 0.22;

        const pts = box.points;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const wx = box.cx + p.lx * scale;
          const wy = box.baseY + p.ly * scale + dropY;
          const wz = box.cz + p.lz * scale;

          const rnx = p.nx * cosA - p.nz * sinA;
          const rnz = p.nx * sinA + p.nz * cosA;
          const lit = clamp(0.28 + (rnx * LIGHT_DIR.x + p.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z) * 0.72, 0.08, 1);

          const ch = p.chOverride || BOX_RAMP[Math.min(BOX_RAMP.length - 1, Math.floor(lit * BOX_RAMP.length))];
          const color = lit > 0.72 ? p.hi : (lit > 0.38 ? p.main : p.dark);

          plotPoint(wx, wy, wz, ch, color, cosA, sinA, fov, cx, cy, charAspect);
        }
      }
    }

    // -----------------------------------------------------------------------
    // STAGE 5: Floating ASCII Art "Gửi [name]" + Wish Paragraph Underneath
    // Un-rotated with 3D perspective, gently bobbing in front of the tree
    // -----------------------------------------------------------------------
    if (animTime >= T_TEXT_SHOW && asciiTextCells.length > 0) {
      const textAge = animTime - T_TEXT_SHOW;
      const reveal = easeOutCubic(textAge / 1.35);
      const floatBob = Math.sin(textAge * 1.8) * 0.75;
      const riseOffset = (1 - reveal) * 2.2;

      const baseCol = Math.round(cols * 0.5);
      const baseRow = Math.round(rows * 0.47 + floatBob + riseOffset);

      for (let i = 0; i < asciiTextCells.length; i++) {
        const cell = asciiTextCells[i];
        if (cell.order > reveal) continue;

        const c = baseCol + cell.dx;
        const r = baseRow + cell.dy;
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;

        const idx = r * cols + c;
        if (cell.isHalo) {
          forceCell(idx, '', '');
        } else {
          forceCell(idx, cell.ch, cell.color);
        }
      }
    }

    // -----------------------------------------------------------------------
    // Foreground Snowflakes (near layer)
    // -----------------------------------------------------------------------
    for (let i = 0; i < snowflakes.length; i++) {
      const s = snowflakes[i];
      if (s.layer >= 0.55) {
        const sc = Math.floor(s.x);
        const sr = Math.floor(s.y);
        if (sc >= 0 && sc < cols && sr >= 0 && sr < rows) {
          const idx = sr * cols + sc;
          if (depthBuf[idx] > -50) {
            setCell(
              idx,
              0.1,
              s.ch,
              s.layer > 0.85 ? '#ffffff' : 'rgba(241, 245, 249, 0.85)'
            );
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // Color-Bucketed Canvas Rendering
    // -----------------------------------------------------------------------
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    ctx.font = `700 ${fontSize}px 'JetBrains Mono', ui-monospace, monospace`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const offsetX = (window.innerWidth - cols * cellW) * 0.5;
    const offsetY = (window.innerHeight - rows * cellH) * 0.5;

    for (const bucket of colorBuckets.values()) {
      bucket.length = 0;
    }

    for (let i = 0; i < activeCount; i++) {
      const idx = activeList[i];
      const ch = charBuf[idx];
      if (!ch) continue;
      const col = colorBuf[idx];
      let bucket = colorBuckets.get(col);
      if (!bucket) {
        bucket = [];
        colorBuckets.set(col, bucket);
      }
      bucket.push(idx);
    }

    for (const [col, bucket] of colorBuckets.entries()) {
      if (bucket.length === 0) continue;
      ctx.fillStyle = col;
      for (let i = 0; i < bucket.length; i++) {
        const idx = bucket[i];
        const r = (idx / cols) | 0;
        const c = idx - r * cols;
        ctx.fillText(charBuf[idx], offsetX + c * cellW, offsetY + r * cellH);
      }
    }

    requestAnimationFrame(frame);
  }
})();
