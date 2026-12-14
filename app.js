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
      presentPreset: 'km',
      topper: 'star',
      weather: 'snow',
      baubleStyle: 'default',
      music: 'christmas.mp3'
    },
    love: {
      displayName: 'Người thương',
      wish: 'Chúc em một mùa Giáng Sinh thật ngọt ngào, ấm áp và luôn hạnh phúc bên anh!',
      presentPreset: 'love',
      topper: 'heart',
      weather: 'hearts',
      baubleStyle: 'love',
      music: 'love.mp3'
    },
    tt: {
      displayName: 'Trong Peo',
      wish: 'Chúc cậu BMI về mức bình thường, hết bị gout và sớm giành lại người thương',
      presentPreset: 'fastfood',
      topper: 'star',
      weather: 'snow',
      baubleStyle: 'default',
      music: 'christmas.mp3'
    },
    capi: {
      displayName: 'pi',
      wish: 'Chúc cậu Giáng Sinh bình an, thi đc điểm cao và đc gặp nhiều capu',
      presentPreset: 'capi',
      topper: 'star',
      weather: 'snow',
      baubleStyle: 'capi',
      music: 'christmas.mp3'
    },
    tlan: {
      displayName: 'Lan',
      wish: 'Chúc bạn có một Noel bình an, thi được điểm cao và nhớ giữ gìn sức khỏe',
      presentPreset: 'tlan',
      topper: 'star',
      weather: 'snow',
      baubleStyle: 'tlan',
      music: 'love.mp3'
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

  const btnBack = document.getElementById('btn-back');
  const btnWish = document.getElementById('btn-wish');
  const btnReplay = document.getElementById('btn-replay');
  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');
  const bgMusic = document.getElementById('bg-music');

  let isMuted = false;
  let showWishText = true;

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
  let currentTopper = 'star';
  let currentWeather = 'snow';
  let currentBaubleStyle = 'default';
  let currentMusic = 'christmas.mp3';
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

  let baubles = [];
  function generateBaubles() {
    const count = 32;
    const placed = [];
    const posRng = createRng(20261225);
    const dumplingCount = Math.round(count * 0.6); // 60% dumpling, 40% normal

    for (let i = 0; i < count; i++) {
      const t = 0.07 + (i / count) * 0.78 + (posRng() - 0.5) * 0.025;
      const theta = i * 2.39996 + posRng() * 0.22;
      const clampedT = clamp(t, 0.05, 0.89);
      const radius = 0.112 + (1 - clampedT) * 0.032;
      const r = getPineRadius(clampedT, theta) + radius * 0.76;
      const y = TREE_Y_MIN + clampedT * TREE_HEIGHT;
      const palette = baublePalette[i % baublePalette.length];

      placed.push({
        cx: Math.cos(theta) * r,
        cy: y,
        cz: Math.sin(theta) * r,
        radius,
        dark: palette.dark,
        main: palette.main,
        hi: palette.hi,
        isDumpling: i < dumplingCount,
        isGoldenDumpling: Math.random() < 0.5,
        appearAt: lerp(T_DECOR_START + 0.12, T_DECOR_END, i / count)
      });
    }

    // Randomly shuffle which baubles are dumplings (60%) vs normal (40%) so they don't stick to a pattern
    for (let i = placed.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = placed[i].isDumpling;
      placed[i].isDumpling = placed[j].isDumpling;
      placed[j].isDumpling = tmp;
    }

    baubles = placed;
  }
  generateBaubles();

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

  // 6B. Sculptural 3D Glowing Heart Topper (for "love" preset)
  const heartTopPoints = [];
  {
    const gridN = 26;
    const scaleH = 0.25;
    for (let iy = -gridN; iy <= gridN; iy++) {
      for (let ix = -gridN; ix <= gridN; ix++) {
        // Normalized implicit heart: (x^2 + y^2 - 1)^3 - x^2 * y^3 <= 0
        const hx = (ix / gridN) * 1.32;
        const hy = (iy / gridN) * 1.32 + 0.12;
        const a = hx * hx + hy * hy - 1;
        const val = a * a * a - hx * hx * hy * hy * hy;
        if (val > 0) continue;

        // Smooth 3D puffiness based on distance inside the heart boundary
        const puff = Math.pow(clamp(-val, 0, 1), 0.32);
        const maxZ = puff * 0.12;
        const dist = clamp(1 - puff, 0, 1);
        const px = hx * scaleH;
        const py = (hy - 0.12) * scaleH;

        for (let iz = -2; iz <= 2; iz++) {
          heartTopPoints.push({
            x: px,
            y: STAR_Y + py,
            z: (iz / 2) * maxZ,
            dist
          });
        }
        // Perpendicular heart cross-plane so it looks full from side angles too
        heartTopPoints.push({
          x: 0,
          y: STAR_Y + py,
          z: px,
          dist
        });
      }
    }
  }

  // Unit offsets for cute 3D mini-heart baubles (used in "love" preset)
  const miniHeartOffsets = [];
  {
    const g = 7;
    for (let iy = -g; iy <= g; iy++) {
      for (let ix = -g; ix <= g; ix++) {
        const hx = (ix / g) * 1.3;
        const hy = (iy / g) * 1.3 + 0.12;
        const a = hx * hx + hy * hy - 1;
        const val = a * a * a - hx * hx * hy * hy * hy;
        if (val > 0) continue;
        const puff = Math.pow(clamp(-val, 0, 1), 0.35) * 0.65;
        for (let iz = -1; iz <= 1; iz++) {
          miniHeartOffsets.push({
            nx: hx * 0.85,
            ny: (hy - 0.12) * 0.85,
            nz: iz * puff
          });
        }
      }
    }
  }

  // Unit offsets for tiny 3D capybara ornaments on tree branches (used in "capi" preset)
  const miniCapiOffsets = [];
  {
    // Plump oval body
    for (let li = 0; li <= 6; li++) {
      const phi = (li / 6) * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const lonN = li === 0 || li === 6 ? 1 : Math.max(4, Math.round(sinP * 12));
      for (let lj = 0; lj < lonN; lj++) {
        const th = (lj / lonN) * Math.PI * 2;
        miniCapiOffsets.push({
          nx: sinP * Math.cos(th) * 0.92,
          ny: cosP * 0.72 - 0.10,
          nz: sinP * Math.sin(th) * 1.15,
          part: 'body'
        });
      }
    }
    // Blocky capybara head facing +Z
    for (let x = -0.48; x <= 0.48; x += 0.24) {
      for (let y = 0.08; y <= 0.72; y += 0.22) {
        for (let z = 0.65; z <= 1.35; z += 0.24) {
          const isEye = Math.abs(Math.abs(x) - 0.42) < 0.15 && y > 0.42 && y < 0.62 && z > 0.85 && z < 1.15;
          const isNose = Math.abs(x) < 0.26 && y > 0.22 && y < 0.48 && z > 1.25;
          miniCapiOffsets.push({
            nx: x,
            ny: y,
            nz: z,
            part: isEye || isNose ? 'face' : 'head'
          });
        }
      }
    }
    // Cute little ears
    miniCapiOffsets.push({ nx: -0.45, ny: 0.86, nz: 0.65, part: 'ear' });
    miniCapiOffsets.push({ nx: 0.45, ny: 0.86, nz: 0.65, part: 'ear' });
    // Tiny orange balanced on top of head!
    miniCapiOffsets.push({ nx: 0, ny: 0.92, nz: 0.95, part: 'orange' });
    miniCapiOffsets.push({ nx: 0.16, ny: 0.90, nz: 0.95, part: 'orange' });
    miniCapiOffsets.push({ nx: -0.16, ny: 0.90, nz: 0.95, part: 'orange' });
    miniCapiOffsets.push({ nx: 0, ny: 1.08, nz: 0.95, part: 'leaf' });
  }

  // Unit offsets for 3D Har Gow (pleated dumpling) ornaments (used in "tlan" preset)
  const harGowOffsets = [];
  {
    // Plump crescent-domed dumpling belly with sculpted vertical pleats
    for (let li = 0; li <= 8; li++) {
      const phi = (li / 8) * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const lonN = li === 0 || li === 8 ? 1 : Math.max(6, Math.round(sinP * 18));
      for (let lj = 0; lj < lonN; lj++) {
        const th = (lj / lonN) * Math.PI * 2;
        const pleat = cosP > -0.1 ? 1 + 0.14 * Math.cos(th * 7) * clamp(cosP + 0.25, 0, 1) : 1;
        // Slightly flat bottom, wider crescent waist, pleated domed top
        const yFlat = cosP < -0.55 ? -0.55 : cosP * 0.85;
        const nx = sinP * Math.cos(th) * 1.18 * pleat;
        const ny = yFlat;
        const nz = sinP * Math.sin(th) * 0.88 * pleat;
        const isRidge = cosP > 0.55 && Math.cos(th * 7) > 0.35;
        const isBelly = cosP > -0.35 && cosP < 0.35;
        harGowOffsets.push({ nx, ny, nz, isRidge, isBelly });
      }
    }
    // Crimped pleated top crest running across the dumpling
    for (let u = -0.85; u <= 0.85; u += 0.22) {
      const scallop = Math.sin((u + 0.85) * 9.5) * 0.12;
      harGowOffsets.push({
        nx: u,
        ny: 0.88 + scallop,
        nz: Math.sin(u * 2.2) * 0.14,
        isRidge: true,
        isBelly: false
      });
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

  // =========================================================================
  // "love" Preset Builders: Flower Bouquets & Standing Flowers
  // =========================================================================
  function buildFlowerBouquet(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const cosR = Math.cos(cfg.rot);
    const sinR = Math.sin(cfg.rot);

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      const rx = lx * cosR - lz * sinR;
      const rz = lx * sinR + lz * cosR;
      const rnx = nx * cosR - nz * sinR;
      const rnz = nx * sinR + nz * cosR;
      pts.push({ lx: rx, ly, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
    };

    // Paper wrap cone (pastel pink or cream kraft paper)
    const coneH = 0.44;
    for (let li = 0; li <= 24; li++) {
      const t = li / 24;
      const y = 0.02 + t * coneH;
      const r = lerp(0.06, 0.25, t);
      const count = Math.max(12, Math.round(r * 130));
      for (let i = 0; i < count; i++) {
        const th = (i / count) * Math.PI * 2;
        const isRibbon = t > 0.28 && t < 0.40;
        const dCol = isRibbon ? '#9f1239' : cfg.wrapDark;
        const mCol = isRibbon ? '#f43f5e' : cfg.wrapMain;
        const hCol = isRibbon ? '#fda4af' : cfg.wrapHi;
        addLocal(Math.cos(th) * r, y, Math.sin(th) * r, Math.cos(th), 0.25, Math.sin(th), dCol, mCol, hCol, isRibbon ? '=' : '');
      }
    }

    // Lush green foliage collar around the rim
    for (let i = 0; i < 42; i++) {
      const th = (i / 42) * Math.PI * 2;
      const r = 0.22 + (i % 3) * 0.035;
      const y = coneH + 0.03 + (i % 2) * 0.03;
      addLocal(Math.cos(th) * r, y, Math.sin(th) * r, Math.cos(th), 0.7, Math.sin(th), '#14532d', '#16a34a', '#4ade80', '^');
    }

    // Cluster of blooming roses on top of the bouquet
    const roseOffsets = [
      { x: 0, y: coneH + 0.14, z: 0, r: 0.11, d: '#9f1239', m: '#e11d48', h: '#fda4af' },
      { x: 0.13, y: coneH + 0.09, z: 0.08, r: 0.095, d: '#be185d', m: '#f472b6', h: '#fbcfe8' },
      { x: -0.13, y: coneH + 0.09, z: 0.08, r: 0.095, d: '#991b1b', m: '#ef4444', h: '#fecaca' },
      { x: 0.12, y: coneH + 0.08, z: -0.10, r: 0.095, d: '#cbd5e1', m: '#fff1f2', h: '#ffffff' },
      { x: -0.12, y: coneH + 0.08, z: -0.10, r: 0.095, d: '#be185d', m: '#ec4899', h: '#f9a8d4' },
      { x: 0, y: coneH + 0.07, z: 0.16, r: 0.09, d: '#9f1239', m: '#f43f5e', h: '#fecdd3' },
      { x: 0, y: coneH + 0.07, z: -0.16, r: 0.09, d: '#c2410c', m: '#fb923c', h: '#fed7aa' }
    ];
    for (const rose of roseOffsets) {
      for (let li = 0; li <= 5; li++) {
        const phi = (li / 5) * Math.PI;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        const lonN = li === 0 || li === 5 ? 1 : Math.max(5, Math.round(sinP * 12));
        for (let lj = 0; lj < lonN; lj++) {
          const th = (lj / lonN) * Math.PI * 2;
          const nx = sinP * Math.cos(th);
          const ny = cosP;
          const nz = sinP * Math.sin(th);
          addLocal(
            rose.x + nx * rose.r,
            rose.y + ny * rose.r * 0.85,
            rose.z + nz * rose.r,
            nx, ny, nz,
            rose.d, rose.m, rose.h,
            '@'
          );
        }
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  function buildStandingFlower(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const cosR = Math.cos(cfg.rot);
    const sinR = Math.sin(cfg.rot);

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      const rx = lx * cosR - lz * sinR;
      const rz = lx * sinR + lz * cosR;
      const rnx = nx * cosR - nz * sinR;
      const rnz = nx * sinR + nz * cosR;
      pts.push({ lx: rx, ly, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
    };

    const stemH = cfg.h || 0.48;
    // Tall graceful green stem
    for (let li = 0; li <= 26; li++) {
      const t = li / 26;
      const y = 0.01 + t * stemH;
      const sway = Math.sin(t * Math.PI) * 0.025;
      for (let a = 0; a < 8; a++) {
        const th = (a / 8) * Math.PI * 2;
        addLocal(sway + Math.cos(th) * 0.022, y, Math.sin(th) * 0.022, Math.cos(th), 0.1, Math.sin(th), '#14532d', '#16a34a', '#4ade80', '|');
      }
    }
    // Two sculpted leaves on the stem
    for (const side of [-1, 1]) {
      const leafY = stemH * (side > 0 ? 0.45 : 0.62);
      for (let u = 0; u <= 1; u += 0.1) {
        const width = Math.sin(u * Math.PI) * 0.055;
        for (let w = -width; w <= width + 0.001; w += 0.022) {
          addLocal(side * (0.03 + u * 0.14), leafY + u * 0.06, w, 0, 1, 0, '#14532d', '#22c55e', '#86efac', '~');
        }
      }
    }
    // Blooming 6-petal flower head
    const headY = stemH + 0.04;
    for (let p = 0; p < 6; p++) {
      const pAng = (p / 6) * Math.PI * 2;
      const dirX = Math.cos(pAng);
      const dirZ = Math.sin(pAng);
      const perpX = -dirZ;
      const perpZ = dirX;
      for (let u = 0.15; u <= 1; u += 0.10) {
        const w = Math.sin(u * Math.PI) * 0.065;
        const cupY = headY + Math.pow(u, 1.4) * 0.08;
        for (let s = -w; s <= w + 0.001; s += 0.02) {
          addLocal(
            dirX * u * 0.18 + perpX * s,
            cupY,
            dirZ * u * 0.18 + perpZ * s,
            dirX * 0.4, 0.9, dirZ * 0.4,
            cfg.dark, cfg.main, cfg.hi,
            '@'
          );
        }
      }
    }
    // Golden center pistil
    for (let r = 0; r <= 0.055; r += 0.02) {
      for (let a = 0; a < 10; a++) {
        const th = (a / 10) * Math.PI * 2;
        addLocal(Math.cos(th) * r, headY + 0.035, Math.sin(th) * r, 0, 1, 0, '#ca8a04', '#facc15', '#fef08a', '*');
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  // =========================================================================
  // "fastfood" Preset Builders: Burger, Fries, Chicken Bucket, Leaning Pizza
  // =========================================================================
  function buildBurger(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const R = cfg.r || 0.27;

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      pts.push({ lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride });
    };

    const addCylinder = (y0, y1, rad, dCol, mCol, hCol, ch = '', wavy = 0) => {
      const stepsY = Math.max(2, Math.round((y1 - y0) / 0.018));
      for (let iy = 0; iy <= stepsY; iy++) {
        const y = lerp(y0, y1, iy / stepsY);
        const count = Math.max(24, Math.round(rad * 165));
        for (let i = 0; i < count; i++) {
          const th = (i / count) * Math.PI * 2;
          const r = rad + (wavy ? Math.sin(th * 9) * wavy : 0);
          addLocal(Math.cos(th) * r, y, Math.sin(th) * r, Math.cos(th), 0.15, Math.sin(th), dCol, mCol, hCol, ch);
        }
      }
    };

    // 1. Bottom golden bun
    addCylinder(0.01, 0.09, R * 0.96, '#92400e', '#d97706', '#fbbf24', '#');
    // 2. Juicy seared beef patty
    addCylinder(0.09, 0.17, R * 1.02, '#2c0f04', '#5c240c', '#7c2d12', '@');
    // 3. Melted cheddar cheese (square corners peeking out!)
    for (let x = -R * 0.92; x <= R * 0.92; x += 0.022) {
      for (let z = -R * 0.92; z <= R * 0.92; z += 0.022) {
        const edge = Math.max(Math.abs(x), Math.abs(z)) / (R * 0.92);
        if (edge > 0.78) {
          const droop = (edge - 0.78) * 0.14;
          addLocal(x, 0.185 - droop, z, x, 0.5, z, '#ca8a04', '#facc15', '#fef08a', '=');
        }
      }
    }
    // 4. Red tomato layer
    addCylinder(0.185, 0.22, R * 0.96, '#991b1b', '#ef4444', '#fca5a5', '%');
    // 5. Crinkled green lettuce layer
    addCylinder(0.22, 0.26, R * 1.06, '#15803d', '#22c55e', '#86efac', '~', 0.028);
    // 6. Domed sesame-seed top bun
    const domeBase = 0.26;
    const domeH = 0.16;
    for (let li = 0; li <= 12; li++) {
      const phi = (li / 12) * (Math.PI / 2);
      const r = Math.cos(phi) * R * 0.98;
      const y = domeBase + Math.sin(phi) * domeH;
      const count = li === 12 ? 1 : Math.max(12, Math.round(r * 170));
      for (let i = 0; i < count; i++) {
        const th = (i / count) * Math.PI * 2 + li * 0.4;
        const isSesame = li >= 4 && li <= 10 && (i % 7 === 0);
        addLocal(
          Math.cos(th) * r, y, Math.sin(th) * r,
          Math.cos(th) * Math.cos(phi), Math.sin(phi), Math.sin(th) * Math.cos(phi),
          isSesame ? '#fef3c7' : '#92400e',
          isSesame ? '#ffffff' : '#d97706',
          isSesame ? '#ffffff' : '#fbbf24',
          isSesame ? '*' : '#'
        );
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  function buildFrenchFries(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const cosR = Math.cos(cfg.rot);
    const sinR = Math.sin(cfg.rot);

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      const rx = lx * cosR - lz * sinR;
      const rz = lx * sinR + lz * cosR;
      const rnx = nx * cosR - nz * sinR;
      const rnz = nx * sinR + nz * cosR;
      pts.push({ lx: rx, ly, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
    };

    const boxH = 0.34;
    const step = 0.017;
    // Red tapered fry carton
    for (let y = 0.01; y <= boxH; y += step) {
      const v = y / boxH;
      const hw = lerp(0.14, 0.21, v);
      const hd = lerp(0.08, 0.11, v);
      const frontCut = Math.pow(v, 1.4);
      // Front & Back
      for (let x = -hw; x <= hw + 0.001; x += step) {
        const u = x / hw;
        const arch = Math.abs(v - (0.36 + 0.24 * Math.sin(Math.abs(u) * Math.PI))) < 0.075 && Math.abs(u) < 0.65;
        const dCol = arch ? '#ca8a04' : '#991b1b';
        const mCol = arch ? '#facc15' : '#dc2626';
        const hCol = arch ? '#fef08a' : '#f87171';
        // Front dips slightly lower in the middle like real fry cartons
        if (v < 0.84 + Math.abs(u) * 0.16) {
          addLocal(x, y, hd, 0, 0, 1, dCol, mCol, hCol, arch ? '@' : '#');
        }
        addLocal(x, y, -hd, 0, 0, -1, dCol, mCol, hCol, arch ? '@' : '#');
      }
      // Left & Right sides
      for (let z = -hd; z <= hd + 0.001; z += step) {
        addLocal(hw, y, z, 1, 0, 0, '#7f1d1d', '#b91c1c', '#ef4444', '#');
        addLocal(-hw, y, z, -1, 0, 0, '#7f1d1d', '#b91c1c', '#ef4444', '#');
      }
      void frontCut;
    }

    // Generous burst of crispy golden french fry sticks sticking out the top
    const fryCount = 22;
    for (let f = 0; f < fryCount; f++) {
      const fx = ((f % 7) - 3) * 0.052 + ((f * 17) % 5 - 2) * 0.008;
      const fz = (Math.floor(f / 7) - 1) * 0.055;
      const leanX = fx * 0.35;
      const fryH = 0.22 + ((f * 29) % 10) * 0.018;
      for (let fy = boxH * 0.72; fy <= boxH + fryH; fy += 0.018) {
        const frac = (fy - boxH * 0.72) / (fryH + boxH * 0.28);
        const px = fx + leanX * frac;
        addLocal(px, fy, fz, 0.3, 0.7, 0.6, '#ca8a04', '#facc15', '#fef08a', '|');
        addLocal(px + 0.016, fy, fz, 0.5, 0.6, 0.5, '#a16207', '#eab308', '#fde047', '|');
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  function buildChickenBucket(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      pts.push({ lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride });
    };

    const bucketH = 0.44;
    // Iconic red-and-white vertically striped tapered bucket
    for (let li = 0; li <= 26; li++) {
      const v = li / 26;
      const y = 0.01 + v * bucketH;
      const r = lerp(0.18, 0.24, v);
      const count = Math.round(r * 170);
      for (let i = 0; i < count; i++) {
        const th = (i / count) * Math.PI * 2;
        const stripe = Math.floor((th / (Math.PI * 2)) * 12) % 2 === 0;
        const isRim = v > 0.92;
        const dCol = isRim ? '#cbd5e1' : (stripe ? '#991b1b' : '#cbd5e1');
        const mCol = isRim ? '#ffffff' : (stripe ? '#dc2626' : '#f8fafc');
        const hCol = isRim ? '#ffffff' : (stripe ? '#f87171' : '#ffffff');
        addLocal(Math.cos(th) * r, y, Math.sin(th) * r, Math.cos(th), 0.15, Math.sin(th), dCol, mCol, hCol, '#');
      }
    }

    // Overflowing crispy golden-brown fried chicken pieces on top
    const pieces = [
      { x: 0, y: bucketH + 0.08, z: 0, rx: 0.12, ry: 0.10, rz: 0.10 },
      { x: 0.12, y: bucketH + 0.04, z: 0.08, rx: 0.10, ry: 0.085, rz: 0.09 },
      { x: -0.12, y: bucketH + 0.05, z: 0.07, rx: 0.10, ry: 0.09, rz: 0.09 },
      { x: 0.08, y: bucketH + 0.05, z: -0.11, rx: 0.11, ry: 0.085, rz: 0.09 },
      { x: -0.10, y: bucketH + 0.04, z: -0.09, rx: 0.10, ry: 0.08, rz: 0.10 }
    ];
    for (const pc of pieces) {
      for (let li = 0; li <= 6; li++) {
        const phi = (li / 6) * Math.PI;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        const lonN = li === 0 || li === 6 ? 1 : Math.max(5, Math.round(sinP * 14));
        for (let lj = 0; lj < lonN; lj++) {
          const th = (lj / lonN) * Math.PI * 2;
          const bump = 1 + 0.14 * Math.sin(th * 3 + li * 2);
          const nx = sinP * Math.cos(th);
          const ny = cosP;
          const nz = sinP * Math.sin(th);
          addLocal(
            pc.x + nx * pc.rx * bump,
            pc.y + ny * pc.ry * bump,
            pc.z + nz * pc.rz * bump,
            nx, ny, nz,
            '#78350f', '#b45309', '#f59e0b',
            '@'
          );
        }
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  function buildLeaningPizza(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);

    // Orient pizza so its face points outward away from the tree, tilted ~30 deg leaning against the tree!
    const outAngle = cfg.angle;
    const cosOut = Math.cos(outAngle);
    const sinOut = Math.sin(outAngle);
    const tilt = 0.48; // leans back into the tree boughs
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    const R = cfg.r || 0.42;

    // Pepproni disc centers in local pizza disc coords (u, v) in [-R, R]
    const pepperonis = [
      { u: 0, v: 0, r: 0.075 },
      { u: 0.18, v: 0.12, r: 0.072 },
      { u: -0.18, v: 0.14, r: 0.072 },
      { u: 0.16, v: -0.16, r: 0.072 },
      { u: -0.17, v: -0.14, r: 0.072 },
      { u: 0.0, v: 0.24, r: 0.068 },
      { u: 0.0, v: -0.24, r: 0.068 }
    ];

    const gridN = 22;
    for (let iv = -gridN; iv <= gridN; iv++) {
      for (let iu = -gridN; iu <= gridN; iu++) {
        const u = (iu / gridN) * R;
        const v = (iv / gridN) * R;
        const r = Math.hypot(u, v);
        if (r > R) continue;

        let dCol, mCol, hCol, ch;
        if (r > R * 0.84) {
          // Baked golden outer crust
          dCol = '#92400e'; mCol = '#d97706'; hCol = '#fbbf24'; ch = '#';
        } else {
          let isPep = false;
          for (const pep of pepperonis) {
            if (Math.hypot(u - pep.u, v - pep.v) < pep.r) {
              isPep = true;
              break;
            }
          }
          const isBasil = !isPep && ((iu * 7 + iv * 13) & 31) === 0;
          if (isPep) {
            dCol = '#7f1d1d'; mCol = '#dc2626'; hCol = '#f87171'; ch = '@';
          } else if (isBasil) {
            dCol = '#14532d'; mCol = '#16a34a'; hCol = '#4ade80'; ch = '*';
          } else {
            // Melted golden mozzarella cheese
            dCol = '#ca8a04'; mCol = '#facc15'; hCol = '#fef08a'; ch = '%';
          }
        }

        // Local vertical standing disc (v + R so bottom sits on ground y = 0), then tilt back toward tree
        const up = v + R;
        const localRadial = -up * sinT; // leans inward toward tree center
        const localY = up * cosT + 0.01;
        const localTan = u;

        // Add front face + slight crust thickness on back
        for (const thick of [0, -0.035]) {
          const rad = localRadial + thick * cosT;
          const lx = rad * cosOut - localTan * sinOut;
          const lz = rad * sinOut + localTan * cosOut;
          const nx = cosOut * cosT;
          const nz = sinOut * cosT;
          const ny = sinT;
          pts.push({
            lx,
            ly: localY,
            lz,
            nx: thick < 0 ? -nx : nx,
            ny,
            nz: thick < 0 ? -nz : nz,
            dark: thick < 0 ? '#78350f' : dCol,
            main: thick < 0 ? '#b45309' : mCol,
            hi: thick < 0 ? '#d97706' : hCol,
            chOverride: thick < 0 ? '=' : ch
          });
        }
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  // =========================================================================
  // "capi" Preset Builders: Capybaras (various sizes) & 3D Lotus Flowers
  // =========================================================================
  function buildCapybara(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const cosR = Math.cos(cfg.rot);
    const sinR = Math.sin(cfg.rot);
    const s = cfg.scale || 1.0;

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      const sx = lx * s;
      const sy = ly * s;
      const sz = lz * s;
      const rx = sx * cosR - sz * sinR;
      const rz = sx * sinR + sz * cosR;
      const rnx = nx * cosR - nz * sinR;
      const rnz = nx * sinR + nz * cosR;
      pts.push({ lx: rx, ly: sy, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
    };

    // 1. Plump barrel-shaped warm brown body (elongated along Z)
    for (let li = 0; li <= 12; li++) {
      const phi = (li / 12) * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const lonN = li === 0 || li === 12 ? 1 : Math.max(8, Math.round(sinP * 24));
      for (let lj = 0; lj < lonN; lj++) {
        const th = (lj / lonN) * Math.PI * 2;
        const nx = sinP * Math.cos(th);
        const ny = cosP;
        const nz = sinP * Math.sin(th);
        addLocal(
          nx * 0.17,
          0.19 + ny * 0.15,
          nz * 0.25,
          nx, ny, nz,
          '#451a03', '#92400e', '#d97706'
        );
      }
    }

    // 2. Four stubby dark-brown legs resting on snow ground
    const legPos = [
      { x: -0.09, z: 0.13 }, { x: 0.09, z: 0.13 },
      { x: -0.09, z: -0.13 }, { x: 0.09, z: -0.13 }
    ];
    for (const lp of legPos) {
      for (let y = 0.01; y <= 0.10; y += 0.022) {
        for (let a = 0; a < 10; a++) {
          const th = (a / 10) * Math.PI * 2;
          addLocal(lp.x + Math.cos(th) * 0.04, y, lp.z + Math.sin(th) * 0.04, Math.cos(th), 0, Math.sin(th), '#2c0f04', '#5c240c', '#78350f', '|');
        }
      }
    }

    // 3. Iconic blocky capybara head & flat snout facing +Z
    for (let x = -0.10; x <= 0.101; x += 0.022) {
      for (let y = 0.22; y <= 0.39; y += 0.022) {
        for (let z = 0.16; z <= 0.36; z += 0.022) {
          // Only outer shell of the blocky head
          const onShell =
            Math.abs(x) > 0.078 ||
            y < 0.242 || y > 0.368 ||
            z < 0.182 || z > 0.338;
          if (!onShell) continue;
          const isEye = Math.abs(Math.abs(x) - 0.095) < 0.02 && y > 0.31 && y < 0.35 && z > 0.23 && z < 0.28;
          const isNose = Math.abs(x) < 0.045 && y > 0.27 && y < 0.33 && z > 0.335;
          const isFaceDark = isEye || isNose;
          addLocal(
            x, y, z,
            x * 4, (y - 0.30) * 4, (z - 0.25) * 4,
            isFaceDark ? '#020617' : '#5c240c',
            isFaceDark ? '#0f172a' : '#a1521b',
            isFaceDark ? '#1e293b' : '#d97706',
            isFaceDark ? '@' : ''
          );
        }
      }
    }

    // 4. Two cute small rounded ears on top of the head
    for (const side of [-1, 1]) {
      for (let a = 0; a < 10; a++) {
        const th = (a / 10) * Math.PI * 2;
        addLocal(side * 0.085 + Math.cos(th) * 0.022, 0.41 + Math.sin(th) * 0.022, 0.19, side, 0.8, 0, '#2c0f04', '#5c240c', '#92400e', '#');
      }
    }

    // 5. Optional tiny tangerine orange balanced on top of capybara's head!
    if (cfg.hasOrange) {
      for (let li = 0; li <= 5; li++) {
        const phi = (li / 5) * Math.PI;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);
        const lonN = li === 0 || li === 5 ? 1 : Math.max(5, Math.round(sinP * 10));
        for (let lj = 0; lj < lonN; lj++) {
          const th = (lj / lonN) * Math.PI * 2;
          const nx = sinP * Math.cos(th);
          const ny = cosP;
          const nz = sinP * Math.sin(th);
          addLocal(nx * 0.058, 0.445 + ny * 0.052, 0.25 + nz * 0.058, nx, ny, nz, '#c2410c', '#f97316', '#fdba74', '@');
        }
      }
      addLocal(0, 0.51, 0.25, 0, 1, 0, '#14532d', '#22c55e', '#4ade80', '^');
      addLocal(0.025, 0.505, 0.25, 0, 1, 0, '#14532d', '#22c55e', '#4ade80', '~');
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  function buildLotusFlower(cfg, appearAt) {
    const pts = [];
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;
    const rNorm = cfg.dist / GROUND_RADIUS;
    const baseY = 0.055 * (1 - rNorm * rNorm);
    const s = cfg.scale || 1.0;

    const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
      pts.push({ lx: lx * s, ly: ly * s, lz: lz * s, nx, ny, nz, dark, main, hi, chOverride });
    };

    // 1. Wide emerald-green lily pad base
    for (let ri = 1; ri <= 10; ri++) {
      const r = (ri / 10) * 0.34;
      const count = Math.round(r * 110);
      for (let i = 0; i < count; i++) {
        const th = (i / count) * Math.PI * 2;
        // Classic V-notch cut in lily pad
        if (th > 0.15 && th < 0.42) continue;
        addLocal(Math.cos(th) * r, 0.015, Math.sin(th) * r, 0, 1, 0, '#14532d', '#15803d', '#4ade80', '=');
      }
    }

    // 2. Three concentric rings of cupped, pointed lotus petals
    const petalRings = [
      { count: 10, len: 0.28, lift: 0.13, width: 0.075, rotOff: 0, d: '#9d174d', m: '#ec4899', h: '#fbcfe8' },
      { count: 8, len: 0.23, lift: 0.21, width: 0.068, rotOff: 0.35, d: '#be185d', m: '#f472b6', h: '#fce7f3' },
      { count: 6, len: 0.17, lift: 0.25, width: 0.055, rotOff: 0.18, d: '#db2777', m: '#f9a8d4', h: '#ffffff' }
    ];
    for (const ring of petalRings) {
      for (let p = 0; p < ring.count; p++) {
        const pAng = (p / ring.count) * Math.PI * 2 + ring.rotOff;
        const dirX = Math.cos(pAng);
        const dirZ = Math.sin(pAng);
        const perpX = -dirZ;
        const perpZ = dirX;
        for (let u = 0.10; u <= 1.0; u += 0.085) {
          // Pointed teardrop petal profile
          const halfW = Math.sin(Math.pow(u, 0.85) * Math.PI) * ring.width;
          const py = 0.03 + Math.sin(u * Math.PI * 0.65) * ring.lift;
          const dist = u * ring.len;
          for (let w = -halfW; w <= halfW + 0.001; w += 0.022) {
            const isTip = u > 0.72;
            addLocal(
              dirX * dist + perpX * w,
              py,
              dirZ * dist + perpZ * w,
              dirX * 0.45, 0.88, dirZ * 0.45,
              ring.d,
              isTip ? ring.h : ring.m,
              '#ffffff',
              isTip ? '*' : '@'
            );
          }
        }
      }
    }

    // 3. Golden-yellow lotus seed pod / stamen center
    for (let li = 0; li <= 5; li++) {
      const phi = (li / 5) * (Math.PI / 2);
      const r = Math.cos(phi) * 0.085;
      const y = 0.06 + Math.sin(phi) * 0.095;
      const count = li === 5 ? 1 : Math.max(6, Math.round(r * 140));
      for (let i = 0; i < count; i++) {
        const th = (i / count) * Math.PI * 2;
        addLocal(Math.cos(th) * r, y, Math.sin(th) * r, 0, 1, 0, '#ca8a04', '#facc15', '#fef08a', '*');
      }
    }

    return { cx, cz, baseY, appearAt, points: pts };
  }

  function buildPresentsForPreset(preset) {
    if (preset === 'km') {
      const items = [
        (t) => buildPS5({ angle: 1.25, dist: 1.42, h: 0.70, d: 0.42, rot: -0.22 }, t),
        (t) => buildPaintedBox({ angle: 1.98, dist: 1.42, w: 0.56, h: 0.42, d: 0.38, rot: 0.32 }, paintHeineken, t),
        (t) => buildPaintedBox({ angle: 0.58, dist: 1.48, w: 0.36, h: 0.56, d: 0.20, rot: -0.55 }, paintSaiGonBac, t),
        (t) => buildPaintedBox({ angle: 2.68, dist: 1.48, w: 0.36, h: 0.56, d: 0.20, rot: 0.62 }, paintJetCigarette, t),
        (t) => buildPaintedBox({ angle: 3.45, dist: 1.44, w: 0.56, h: 0.42, d: 0.38, rot: 0.20 }, paintTiger, t),
        (t) => buildPaintedBox({ angle: 5.95, dist: 1.44, w: 0.56, h: 0.42, d: 0.38, rot: -0.18 }, paintBeer333, t),
        (t) => buildClassicBox({
          angle: 4.30, dist: 1.36, w: 0.48, h: 0.42, d: 0.44, rot: -0.25,
          dark: '#7f1d1d', box: '#dc2626', hi: '#f87171', ribbon: '#fde047', ribDark: '#ca8a04'
        }, t),
        (t) => buildClassicBox({
          angle: 5.15, dist: 1.36, w: 0.46, h: 0.40, d: 0.42, rot: 0.22,
          dark: '#581c87', box: '#9333ea', hi: '#c084fc', ribbon: '#fde047', ribDark: '#ca8a04'
        }, t)
      ];
      return items.map((fn, idx) => fn(lerp(T_PRESENTS_START, T_PRESENTS_END - 0.35, idx / items.length)));
    }

    if (preset === 'love') {
      const items = [
        // 2 Lush Flower Bouquets
        (t) => buildFlowerBouquet({ angle: 1.42, dist: 1.38, rot: 0.15, wrapDark: '#9d174d', wrapMain: '#fbcfe8', wrapHi: '#fff1f2' }, t),
        (t) => buildFlowerBouquet({ angle: 4.55, dist: 1.40, rot: -0.20, wrapDark: '#92400e', wrapMain: '#fde68a', wrapHi: '#fef9c3' }, t),
        // 3 Standing Blooming Flowers
        (t) => buildStandingFlower({ angle: 2.22, dist: 1.45, rot: 0.2, h: 0.50, dark: '#9f1239', main: '#f43f5e', hi: '#fda4af' }, t),
        (t) => buildStandingFlower({ angle: 0.62, dist: 1.45, rot: -0.3, h: 0.46, dark: '#be185d', main: '#f472b6', hi: '#fbcfe8' }, t),
        (t) => buildStandingFlower({ angle: 3.10, dist: 1.42, rot: 0.4, h: 0.48, dark: '#6d28d9', main: '#c084fc', hi: '#f3e8ff' }, t),
        // 2 Classic Romantic Gifts
        (t) => buildClassicBox({
          angle: 5.45, dist: 1.36, w: 0.48, h: 0.42, d: 0.44, rot: -0.18,
          dark: '#881337', box: '#e11d48', hi: '#fb7185', ribbon: '#ffffff', ribDark: '#cbd5e1'
        }, t),
        (t) => buildClassicBox({
          angle: 3.82, dist: 1.36, w: 0.46, h: 0.40, d: 0.42, rot: 0.28,
          dark: '#9d174d', box: '#f472b6', hi: '#fbcfe8', ribbon: '#fef08a', ribDark: '#eab308'
        }, t)
      ];
      return items.map((fn, idx) => fn(lerp(T_PRESENTS_START, T_PRESENTS_END - 0.35, idx / items.length)));
    }

    if (preset === 'fastfood') {
      const items = [
        // Front: Fried Chicken Bucket, Burger, French Fries, and Leaning Pizza against the tree
        (t) => buildChickenBucket({ angle: 1.58, dist: 1.38 }, t),
        (t) => buildBurger({ angle: 2.34, dist: 1.44, r: 0.28 }, t),
        (t) => buildFrenchFries({ angle: 0.84, dist: 1.44, rot: -0.35 }, t),
        (t) => buildLeaningPizza({ angle: 3.12, dist: 1.24, r: 0.44 }, t),
        // Back half: second set so fastfood shines from all 360° angles
        (t) => buildLeaningPizza({ angle: 6.18, dist: 1.24, r: 0.42 }, t),
        (t) => buildBurger({ angle: 4.02, dist: 1.42, r: 0.26 }, t),
        (t) => buildFrenchFries({ angle: 4.82, dist: 1.42, rot: 0.25 }, t),
        (t) => buildChickenBucket({ angle: 5.52, dist: 1.38 }, t)
      ];
      return items.map((fn, idx) => fn(lerp(T_PRESENTS_START, T_PRESENTS_END - 0.35, idx / items.length)));
    }

    if (preset === 'capi') {
      const items = [
        // 4 Capybaras in various sizes (Mama, Medium, Baby, Chill)
        (t) => buildCapybara({ angle: 1.45, dist: 1.44, rot: 0.35, scale: 1.28, hasOrange: true }, t),
        (t) => buildCapybara({ angle: 2.08, dist: 1.54, rot: 0.10, scale: 0.72, hasOrange: false }, t),
        (t) => buildCapybara({ angle: 4.45, dist: 1.42, rot: -0.55, scale: 1.05, hasOrange: true }, t),
        (t) => buildCapybara({ angle: 3.35, dist: 1.48, rot: 0.85, scale: 0.88, hasOrange: false }, t),
        // 2 Lotus Flowers in 2 slightly different sizes
        (t) => buildLotusFlower({ angle: 0.58, dist: 1.46, scale: 1.12 }, t),
        (t) => buildLotusFlower({ angle: 2.72, dist: 1.48, scale: 0.86 }, t),
        // 2 Classic Christmas Gifts kept alongside
        (t) => buildClassicBox({
          angle: 5.38, dist: 1.36, w: 0.48, h: 0.42, d: 0.44, rot: -0.22,
          dark: '#7f1d1d', box: '#dc2626', hi: '#f87171', ribbon: '#fde047', ribDark: '#ca8a04'
        }, t),
        (t) => buildClassicBox({
          angle: 6.12, dist: 1.38, w: 0.44, h: 0.38, d: 0.42, rot: 0.25,
          dark: '#064e3b', box: '#15803d', hi: '#4ade80', ribbon: '#fde047', ribDark: '#ca8a04'
        }, t)
      ];
      return items.map((fn, idx) => fn(lerp(T_PRESENTS_START, T_PRESENTS_END - 0.35, idx / items.length)));
    }

    if (preset === 'tlan') {
      const buildCat = (cfg, appearAt) => {
        const pts = [];
        const cx = Math.cos(cfg.angle) * cfg.dist;
        const cz = Math.sin(cfg.angle) * cfg.dist;
        const rNorm = cfg.dist / GROUND_RADIUS;
        const baseY = 0.055 * (1 - rNorm * rNorm);
        const cosR = Math.cos(cfg.rot);
        const sinR = Math.sin(cfg.rot);
        const s = cfg.scale || 1.0;

        const coatColor = (lx, ly, lz) => {
          if (cfg.pattern === 'calico') {
            if (lx > 0.03 && ly > 0.16) return { d: '#9a3412', m: '#f97316', h: '#fdba74' };
            if (lx < -0.04 && lz < 0.03 && ly < 0.34) return { d: '#020617', m: '#1e293b', h: '#475569' };
            if (lx < -0.03 && ly > 0.32) return { d: '#020617', m: '#1e293b', h: '#475569' };
            return { d: '#cbd5e1', m: '#f8fafc', h: '#ffffff' };
          }
          if (cfg.pattern === 'cream') {
            // Soft cream/siamese cat with warm cocoa points on ears/paws/tail
            if (ly < 0.05 || lz < -0.15) return { d: '#5c240c', m: '#92400e', h: '#b45309' };
            return { d: '#e2e8f0', m: '#fef3c7', h: '#ffffff' };
          }
          // Ginger tabby with stripes & cream chest/paws
          if (lz > 0.08 && Math.abs(lx) < 0.07 && ly < 0.28) {
            return { d: '#fde68a', m: '#fef3c7', h: '#ffffff' };
          }
          const stripe = Math.sin(ly * 38 + lx * 14) > 0.45;
          if (stripe) return { d: '#7c2d12', m: '#c2410c', h: '#ea580c' };
          return { d: '#b45309', m: '#f59e0b', h: '#fde68a' };
        };

        const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
          const sx = lx * s, sy = ly * s, sz = lz * s;
          const rx = sx * cosR - sz * sinR;
          const rz = sx * sinR + sz * cosR;
          const rnx = nx * cosR - nz * sinR;
          const rnz = nx * sinR + nz * cosR;
          pts.push({ lx: rx, ly: sy, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
        };

        const addCatHeadAndEars = (headY, headZ) => {
          // Round cat head
          for (let li = 0; li <= 9; li++) {
            const phi = (li / 9) * Math.PI;
            const sinP = Math.sin(phi);
            const cosP = Math.cos(phi);
            const lonN = li === 0 || li === 9 ? 1 : Math.max(6, Math.round(sinP * 20));
            for (let lj = 0; lj < lonN; lj++) {
              const th = (lj / lonN) * Math.PI * 2;
              const nx = sinP * Math.cos(th);
              const ny = cosP;
              const nz = sinP * Math.sin(th);
              const lx = nx * 0.112;
              const ly = headY + ny * 0.098;
              const lz = headZ + nz * 0.102;
              const isEye = nz > 0.65 && Math.abs(Math.abs(nx) - 0.38) < 0.18 && ny > 0.05 && ny < 0.32;
              const isNose = nz > 0.85 && Math.abs(nx) < 0.16 && ny > -0.22 && ny < 0.02;
              if (isEye) {
                addLocal(lx, ly, lz, nx, ny, nz, '#020617', '#0f172a', '#1e293b', '@');
              } else if (isNose) {
                addLocal(lx, ly, lz, nx, ny, nz, '#be185d', '#f472b6', '#fbcfe8', '*');
              } else {
                const c = coatColor(lx, ly, lz);
                addLocal(lx, ly, lz, nx, ny, nz, c.d, c.m, c.h);
              }
            }
          }
          // Two tall pointed triangular cat ears (with pink inner ears)
          for (const side of [-1, 1]) {
            for (let u = 0; u <= 1; u += 0.16) {
              const w = (1 - u) * 0.048;
              const ey = headY + 0.078 + u * 0.095;
              const exBase = side * (0.066 + u * 0.015);
              for (let dx = -w; dx <= w + 0.001; dx += 0.018) {
                const isInner = Math.abs(dx) < w * 0.55 && u < 0.72;
                const c = coatColor(exBase + dx, ey, headZ);
                addLocal(exBase + dx, ey, headZ + 0.02, 0, 0.4, 0.9, isInner ? '#be185d' : c.d, isInner ? '#fda4af' : c.m, isInner ? '#fff1f2' : c.h, '^');
                addLocal(exBase + dx, ey, headZ - 0.01, 0, 0.4, -0.9, c.d, c.m, c.h, '^');
              }
            }
          }
        };

        if (cfg.pose === 'stand') {
          // STANDING CAT: horizontal torso on 4 straight legs + upright curled tail
          for (let li = 0; li <= 11; li++) {
            const phi = (li / 11) * Math.PI;
            const sinP = Math.sin(phi);
            const cosP = Math.cos(phi);
            const lonN = li === 0 || li === 11 ? 1 : Math.max(8, Math.round(sinP * 22));
            for (let lj = 0; lj < lonN; lj++) {
              const th = (lj / lonN) * Math.PI * 2;
              const nx = sinP * Math.cos(th);
              const ny = cosP;
              const nz = sinP * Math.sin(th);
              const lx = nx * 0.105;
              const ly = 0.22 + ny * 0.095;
              const lz = nz * 0.21;
              const c = coatColor(lx, ly, lz);
              addLocal(lx, ly, lz, nx, ny, nz, c.d, c.m, c.h);
            }
          }
          // 4 standing cat legs
          const legs = [
            { x: -0.055, z: 0.13 }, { x: 0.055, z: 0.13 },
            { x: -0.055, z: -0.13 }, { x: 0.055, z: -0.13 }
          ];
          for (const leg of legs) {
            for (let y = 0.01; y <= 0.16; y += 0.022) {
              for (let a = 0; a < 8; a++) {
                const th = (a / 8) * Math.PI * 2;
                const c = y < 0.045 ? { d: '#cbd5e1', m: '#f8fafc', h: '#ffffff' } : coatColor(leg.x, y, leg.z);
                addLocal(leg.x + Math.cos(th) * 0.028, y, leg.z + Math.sin(th) * 0.028, Math.cos(th), 0, Math.sin(th), c.d, c.m, c.h, '|');
              }
            }
          }
          addCatHeadAndEars(0.32, 0.21);
          // High upright standing tail with cute tip curl
          for (let u = 0; u <= 1; u += 0.06) {
            const ty = 0.24 + u * 0.24;
            const tz = -0.20 - Math.sin(u * Math.PI * 0.7) * 0.05;
            const tx = Math.sin(u * Math.PI * 1.4) * 0.04;
            const c = coatColor(tx, ty, tz);
            addLocal(tx, ty, tz, 0, 0.3, -1, c.d, c.m, c.h, '#');
            addLocal(tx + 0.016, ty, tz, 0.5, 0.3, -0.8, c.d, c.m, c.h, '#');
          }
        } else if (cfg.pose === 'lay') {
          // LYING DOWN CAT: cozy cat loaf resting low on the white snow
          for (let li = 0; li <= 11; li++) {
            const phi = (li / 11) * Math.PI;
            const sinP = Math.sin(phi);
            const cosP = Math.cos(phi);
            const lonN = li === 0 || li === 11 ? 1 : Math.max(8, Math.round(sinP * 24));
            for (let lj = 0; lj < lonN; lj++) {
              const th = (lj / lonN) * Math.PI * 2;
              const nx = sinP * Math.cos(th);
              const ny = cosP;
              const nz = sinP * Math.sin(th);
              const lx = nx * 0.135;
              const ly = Math.max(0.015, 0.095 + ny * 0.095);
              const lz = nz * 0.23;
              const c = coatColor(lx, ly, lz);
              addLocal(lx, ly, lz, nx, ny, nz, c.d, c.m, c.h);
            }
          }
          // Front paws stretched forward resting on the snow
          for (const side of [-1, 1]) {
            for (let z = 0.18; z <= 0.31; z += 0.024) {
              addLocal(side * 0.058, 0.028, z, 0, 1, 0.3, '#cbd5e1', '#f8fafc', '#ffffff', '=');
              addLocal(side * 0.058 + 0.018, 0.028, z, 0, 1, 0.3, '#cbd5e1', '#f8fafc', '#ffffff', '=');
            }
          }
          addCatHeadAndEars(0.16, 0.22);
          // Tail curled cozily along the ground around its side
          for (let u = 0; u <= 1; u += 0.06) {
            const ang = Math.PI + u * 1.65;
            const tx = Math.sin(ang) * 0.16;
            const tz = Math.cos(ang) * 0.22 - 0.04;
            const c = coatColor(tx, 0.035, tz);
            addLocal(tx, 0.035, tz, 0, 1, 0, c.d, c.m, c.h, '~');
          }
        } else {
          // SITTING CAT: upright pear-shaped body + tucked front paws + curled tail
          for (let li = 0; li <= 12; li++) {
            const t = li / 12;
            const y = 0.02 + t * 0.28;
            const rad = lerp(0.145, 0.095, Math.pow(t, 0.85)) * Math.sin(clamp(t * 0.88 + 0.12, 0.1, 0.96) * Math.PI);
            const count = Math.max(10, Math.round(rad * 160));
            for (let i = 0; i < count; i++) {
              const th = (i / count) * Math.PI * 2;
              const lx = Math.cos(th) * rad;
              const lz = Math.sin(th) * rad * 1.08;
              const c = coatColor(lx, y, lz);
              addLocal(lx, y, lz, Math.cos(th), 0.15, Math.sin(th), c.d, c.m, c.h);
            }
          }
          for (const side of [-1, 1]) {
            for (let a = 0; a < 10; a++) {
              const th = (a / 10) * Math.PI * 2;
              addLocal(side * 0.055 + Math.cos(th) * 0.032, 0.03, 0.12 + Math.sin(th) * 0.032, 0, 0.8, 0.6, '#cbd5e1', '#f8fafc', '#ffffff', '#');
            }
          }
          addCatHeadAndEars(0.36, 0.02);
          for (let u = 0; u <= 1; u += 0.06) {
            const ty = 0.05 + u * 0.30;
            const tz = -0.13 - Math.sin(u * Math.PI * 0.85) * 0.09;
            const tx = Math.sin(u * Math.PI * 1.2) * 0.05;
            const c = coatColor(tx, ty, tz);
            addLocal(tx, ty, tz, 0, 0.3, -1, c.d, c.m, c.h, '#');
            addLocal(tx + 0.018, ty, tz, 0.5, 0.3, -0.8, c.d, c.m, c.h, '#');
          }
        }

        return { cx, cz, baseY, appearAt, points: pts };
      };

      const buildDog = (cfg, appearAt) => {
        const pts = [];
        const cx = Math.cos(cfg.angle) * cfg.dist;
        const cz = Math.sin(cfg.angle) * cfg.dist;
        const rNorm = cfg.dist / GROUND_RADIUS;
        const baseY = 0.055 * (1 - rNorm * rNorm);
        const cosR = Math.cos(cfg.rot);
        const sinR = Math.sin(cfg.rot);
        const s = cfg.scale || 1.0;

        const coatColor = (lx, ly, lz) => {
          if (cfg.pattern === 'black') {
            // Sleek glossy black dog fur (charcoal-black with subtle slate highlight so 3D form pops!)
            return { d: '#020617', m: '#1e293b', h: '#475569' };
          }
          if (cfg.pattern === 'spotted') {
            const spot = Math.sin(lx * 34 + ly * 26) * Math.cos(lz * 32 - ly * 18) > 0.48;
            if (spot) return { d: '#020617', m: '#1e293b', h: '#334155' };
            return { d: '#cbd5e1', m: '#f8fafc', h: '#ffffff' };
          }
          if (lz > 0.06 && Math.abs(lx) < 0.08 && ly < 0.28) {
            return { d: '#cbd5e1', m: '#f8fafc', h: '#ffffff' };
          }
          if (ly < 0.06) return { d: '#cbd5e1', m: '#f8fafc', h: '#ffffff' };
          return { d: '#92400e', m: '#d97706', h: '#fbbf24' };
        };

        const addLocal = (lx, ly, lz, nx, ny, nz, dark, main, hi, chOverride = '') => {
          const sx = lx * s, sy = ly * s, sz = lz * s;
          const rx = sx * cosR - sz * sinR;
          const rz = sx * sinR + sz * cosR;
          const rnx = nx * cosR - nz * sinR;
          const rnz = nx * sinR + nz * cosR;
          pts.push({ lx: rx, ly: sy, lz: rz, nx: rnx, ny, nz: rnz, dark, main, hi, chOverride });
        };

        // Sturdy sitting dog body
        for (let li = 0; li <= 14; li++) {
          const t = li / 14;
          const y = 0.02 + t * 0.30;
          const rad = lerp(0.158, 0.112, Math.pow(t, 0.8)) * Math.sin(clamp(t * 0.88 + 0.12, 0.1, 0.96) * Math.PI);
          const count = Math.max(14, Math.round(rad * 180));
          for (let i = 0; i < count; i++) {
            const th = (i / count) * Math.PI * 2;
            const lx = Math.cos(th) * rad;
            const lz = Math.sin(th) * rad * 1.15;
            if (t > 0.86) {
              const isTag = lz > 0.08 && Math.abs(lx) < 0.03;
              addLocal(lx, y, lz, Math.cos(th), 0.2, Math.sin(th), isTag ? '#ca8a04' : '#991b1b', isTag ? '#facc15' : '#ef4444', isTag ? '#fef08a' : '#f87171', isTag ? '*' : '=');
            } else {
              const c = coatColor(lx, y, lz);
              addLocal(lx, y, lz, Math.cos(th), 0.15, Math.sin(th), c.d, c.m, c.h);
            }
          }
        }
        // Front dog paws
        for (const side of [-1, 1]) {
          for (let y = 0.02; y <= 0.14; y += 0.022) {
            for (let a = 0; a < 8; a++) {
              const th = (a / 8) * Math.PI * 2;
              const c = coatColor(side * 0.065, y, 0.14);
              addLocal(side * 0.065 + Math.cos(th) * 0.034, y, 0.13 + Math.sin(th) * 0.034, Math.cos(th), 0.2, Math.sin(th), c.d, c.m, c.h);
            }
          }
        }
        // Rounded dog head
        const headY = 0.39;
        for (let li = 0; li <= 10; li++) {
          const phi = (li / 10) * Math.PI;
          const sinP = Math.sin(phi);
          const cosP = Math.cos(phi);
          const lonN = li === 0 || li === 10 ? 1 : Math.max(6, Math.round(sinP * 22));
          for (let lj = 0; lj < lonN; lj++) {
            const th = (lj / lonN) * Math.PI * 2;
            const nx = sinP * Math.cos(th);
            const ny = cosP;
            const nz = sinP * Math.sin(th);
            const lx = nx * 0.122;
            const ly = headY + ny * 0.112;
            const lz = 0.03 + nz * 0.118;
            const isEye = nz > 0.62 && Math.abs(Math.abs(nx) - 0.38) < 0.18 && ny > 0.08 && ny < 0.35;
            if (isEye) {
              // Warm amber eyes on black dog so its cute face stands out clearly!
              const eyeCol = cfg.pattern === 'black'
                ? { d: '#b45309', m: '#fbbf24', h: '#fef08a' }
                : { d: '#020617', m: '#0f172a', h: '#1e293b' };
              addLocal(lx, ly, lz, nx, ny, nz, eyeCol.d, eyeCol.m, eyeCol.h, '@');
            } else {
              const c = coatColor(lx, ly, lz);
              addLocal(lx, ly, lz, nx, ny, nz, c.d, c.m, c.h);
            }
          }
        }
        // Distinct protruding dog snout / muzzle + shiny nose
        for (let x = -0.055; x <= 0.056; x += 0.022) {
          for (let y = headY - 0.055; y <= headY + 0.015; y += 0.022) {
            for (let z = 0.11; z <= 0.205; z += 0.022) {
              const isNose = z > 0.182 && Math.abs(x) < 0.03 && y > headY - 0.02;
              const snoutCol = cfg.pattern === 'black'
                ? { d: '#020617', m: '#1e293b', h: '#475569' }
                : (cfg.pattern === 'spotted'
                  ? { d: '#cbd5e1', m: '#f8fafc', h: '#ffffff' }
                  : { d: '#e2e8f0', m: '#fef3c7', h: '#ffffff' });
              addLocal(
                x, y, z, x * 5, (y - headY) * 5, 1,
                isNose ? '#334155' : snoutCol.d,
                isNose ? '#64748b' : snoutCol.m,
                isNose ? '#94a3b8' : snoutCol.h,
                isNose ? '@' : '#'
              );
            }
          }
        }
        // Two floppy hanging dog ears on the sides of the head
        const earCol = cfg.pattern === 'black' || cfg.pattern === 'spotted'
          ? { d: '#020617', m: '#0f172a', h: '#334155' }
          : { d: '#78350f', m: '#b45309', h: '#d97706' };
        for (const side of [-1, 1]) {
          for (let u = 0; u <= 1; u += 0.14) {
            const ey = headY + 0.06 - u * 0.15;
            const ex = side * (0.125 + Math.sin(u * Math.PI) * 0.02);
            for (let dz = -0.04; dz <= 0.04; dz += 0.022) {
              addLocal(ex, ey, 0.02 + dz, side, -0.2, dz * 4, earCol.d, earCol.m, earCol.h, '#');
            }
          }
        }
        // Cute wagging dog tail behind back
        for (let u = 0; u <= 1; u += 0.08) {
          const ty = 0.08 + u * 0.16;
          const tz = -0.14 - u * 0.11;
          const c = coatColor(0, ty, tz);
          addLocal(0, ty, tz, 0, 0.5, -0.8, c.d, c.m, c.h, '#');
          addLocal(0.02, ty, tz, 0.4, 0.5, -0.8, c.d, c.m, c.h, '#');
        }

        return { cx, cz, baseY, appearAt, points: pts };
      };

      const items = [
        // 1 Bigger Black Dog + 3 Cats (Standing, Sitting, Lying Down), all facing outward away from the tree!
        (t) => buildDog({ angle: 1.50, dist: 1.44, rot: 1.50 - Math.PI / 2, scale: 1.32, pattern: 'black' }, t),
        (t) => buildCat({ angle: 2.30, dist: 1.46, rot: 2.30 - Math.PI / 2, scale: 1.00, pattern: 'calico', pose: 'stand' }, t),
        (t) => buildCat({ angle: 4.35, dist: 1.44, rot: 4.35 - Math.PI / 2, scale: 1.02, pattern: 'tabby', pose: 'sit' }, t),
        (t) => buildCat({ angle: 5.20, dist: 1.48, rot: 5.20 - Math.PI / 2, scale: 1.05, pattern: 'cream', pose: 'lay' }, t),
        // 2 Lush Flower Bouquets
        (t) => buildFlowerBouquet({ angle: 0.62, dist: 1.42, rot: -0.15, wrapDark: '#9d174d', wrapMain: '#fbcfe8', wrapHi: '#fff1f2' }, t),
        (t) => buildFlowerBouquet({ angle: 3.55, dist: 1.42, rot: 0.20, wrapDark: '#9f1239', wrapMain: '#fda4af', wrapHi: '#fff1f2' }, t),
        // Remaining Presents in Red-to-Pink colors!
        (t) => buildClassicBox({
          angle: 2.92, dist: 1.38, w: 0.46, h: 0.40, d: 0.42, rot: 0.18,
          dark: '#881337', box: '#dc2626', hi: '#f87171', ribbon: '#fff1f2', ribDark: '#fda4af'
        }, t),
        (t) => buildClassicBox({
          angle: 5.95, dist: 1.38, w: 0.46, h: 0.42, d: 0.42, rot: -0.22,
          dark: '#be123c', box: '#f43f5e', hi: '#fda4af', ribbon: '#fef08a', ribDark: '#eab308'
        }, t),
        (t) => buildClassicBox({
          angle: 0.02, dist: 1.40, w: 0.44, h: 0.38, d: 0.40, rot: 0.12,
          dark: '#be185d', box: '#f472b6', hi: '#fbcfe8', ribbon: '#ffffff', ribDark: '#e2e8f0'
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
  const heartChars = ['♥', '♡', '♥', '*', '♡'];
  const heartColorsFar = ['rgba(255, 77, 109, 0.45)', 'rgba(255, 117, 143, 0.58)', 'rgba(255, 179, 193, 0.52)'];
  const heartColorsNear = ['#ff4d6d', '#ff758f', '#ffb3c1', '#fecdd3', '#f43f5e'];
  let snowflakes = [];

  function initSnow(c, r) {
    const count = clamp(Math.floor((c * r) / 160), 90, 260);
    const isHearts = currentWeather === 'hearts';
    const charset = isHearts ? heartChars : snowChars;
    snowflakes = [];
    for (let i = 0; i < count; i++) {
      const layer = Math.random();
      snowflakes.push({
        x: Math.random() * c,
        y: Math.random() * r,
        vy: (isHearts ? 4.8 : 6.0) + layer * (isHearts ? 7.5 : 10.5),
        driftAmp: 1.0 + layer * 2.4,
        driftFreq: 0.6 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        ch: charset[Math.floor(Math.random() * charset.length)],
        colorIdx: i,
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
      currentTopper = special.topper || 'star';
      currentWeather = special.weather || 'snow';
      currentBaubleStyle = special.baubleStyle || 'default';
      currentMusic = special.music || 'christmas.mp3';
    } else {
      currentName = cleaned;
      currentWish = DEFAULT_WISH;
      currentPreset = 'default';
      currentTopper = 'star';
      currentWeather = 'snow';
      currentBaubleStyle = 'default';
      currentMusic = 'christmas.mp3';
    }

    if (bgMusic && bgMusic.getAttribute('src') !== currentMusic) {
      bgMusic.setAttribute('src', currentMusic);
      bgMusic.load();
    }

    presents = buildPresentsForPreset(currentPreset);
    generateBaubles();

    started = true;
    sceneRoot.hidden = false;
    resize();
    rebuildAsciiTexts();

    entryScreen.classList.add('fade-out');
    setTimeout(() => {
      if (started) entryScreen.hidden = true;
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

  btnBack.addEventListener('click', () => {
    started = false;
    if (bgMusic) {
      bgMusic.pause();
      bgMusic.currentTime = 0;
    }
    sceneRoot.hidden = true;
    entryScreen.hidden = false;
    entryScreen.classList.remove('fade-out');
    entryInput.value = '';
    requestAnimationFrame(() => entryInput.focus());
  });

  btnWish.addEventListener('click', () => {
    showWishText = !showWishText;
    btnWish.classList.toggle('is-off', !showWishText);
  });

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
    btnMute.textContent = isMuted ? '🔇' : '🔊';
  });

  btnPause.addEventListener('click', () => {
    autoSpin = !autoSpin;
    btnPause.textContent = autoSpin ? '❚❚' : '▶';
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
          const farColor = currentWeather === 'hearts'
            ? heartColorsFar[s.colorIdx % heartColorsFar.length]
            : (s.layer < 0.25 ? 'rgba(186, 230, 253, 0.35)' : 'rgba(226, 232, 240, 0.58)');
          setCell(sr * cols + sc, 999, s.ch, farColor);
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

        if (currentBaubleStyle === 'love') {
          if (bi % 2 === 0) {
            // Cute 3D mini-heart bauble
            const isCrimson = (bi % 4) === 0;
            const dCol = isCrimson ? '#9f1239' : '#be185d';
            const mCol = isCrimson ? '#f43f5e' : '#f472b6';
            const hCol = isCrimson ? '#fecdd3' : '#fff1f2';
            const hr = r * 1.15;
            for (let si = 0; si < miniHeartOffsets.length; si++) {
              const o = miniHeartOffsets[si];
              const wx = b.cx + o.nx * hr;
              const wy = b.cy + o.ny * hr;
              const wz = b.cz + o.nz * hr;
              const rnx = o.nx * cosA - o.nz * sinA;
              const rnz = o.nx * sinA + o.nz * cosA;
              const lit = clamp(0.28 + (rnx * LIGHT_DIR.x + o.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z) * 0.72, 0.08, 1);
              const color = lit > 0.76 ? hCol : (lit > 0.40 ? mCol : dCol);
              plotPoint(wx, wy, wz, lit > 0.7 ? '@' : '#', color, cosA, sinA, fov, cx, cy, charAspect);
            }
          } else {
            // Romantic rose-gold & pearl glossy spheres
            const isPearl = (bi % 4) === 1;
            const dCol = isPearl ? '#cbd5e1' : '#b45309';
            const mCol = isPearl ? '#fff1f2' : '#fbbf24';
            const hCol = isPearl ? '#ffffff' : '#fef08a';
            for (let si = 0; si < sphereOffsets.length; si++) {
              const o = sphereOffsets[si];
              const wx = b.cx + o.nx * r;
              const wy = b.cy + o.ny * r;
              const wz = b.cz + o.nz * r;
              const rnx = o.nx * cosA - o.nz * sinA;
              const rnz = o.nx * sinA + o.nz * cosA;
              const lit = clamp(0.24 + (rnx * LIGHT_DIR.x + o.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z) * 0.76, 0.08, 1);
              const ch = BAUBLE_RAMP[Math.min(BAUBLE_RAMP.length - 1, Math.floor(lit * BAUBLE_RAMP.length))];
              const color = lit > 0.78 ? hCol : (lit > 0.42 ? mCol : dCol);
              plotPoint(wx, wy, wz, ch, color, cosA, sinA, fov, cx, cy, charAspect);
            }
          }
        } else if (currentBaubleStyle === 'capi') {
          if (bi % 2 === 0) {
            // Plump bright tangerine Orange fruit with green stem & leaf
            for (let si = 0; si < sphereOffsets.length; si++) {
              const o = sphereOffsets[si];
              const wx = b.cx + o.nx * r;
              const wy = b.cy + o.ny * r * 0.92;
              const wz = b.cz + o.nz * r;
              const rnx = o.nx * cosA - o.nz * sinA;
              const rnz = o.nx * sinA + o.nz * cosA;
              const lit = clamp(0.24 + (rnx * LIGHT_DIR.x + o.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z) * 0.76, 0.08, 1);
              const ch = BAUBLE_RAMP[Math.min(BAUBLE_RAMP.length - 1, Math.floor(lit * BAUBLE_RAMP.length))];
              const color = lit > 0.78 ? '#fdba74' : (lit > 0.42 ? '#f97316' : '#c2410c');
              plotPoint(wx, wy, wz, ch, color, cosA, sinA, fov, cx, cy, charAspect);
            }
            // Cute green stem & tiny leaf on top of orange
            plotPoint(b.cx, b.cy + r * 0.98, b.cz, '|', '#15803d', cosA, sinA, fov, cx, cy, charAspect);
            plotPoint(b.cx + r * 0.25, b.cy + r * 1.05, b.cz, '~', '#4ade80', cosA, sinA, fov, cx, cy, charAspect);
          } else {
            // Tiny 3D Capybara perched on the tree branch!
            const cr = r * 1.15;
            const outAng = Math.atan2(b.cz, b.cx);
            const cOut = Math.cos(outAng);
            const sOut = Math.sin(outAng);
            for (let si = 0; si < miniCapiOffsets.length; si++) {
              const o = miniCapiOffsets[si];
              // Orient tiny capybara facing outward from the tree
              const ox = o.nx * -sOut + o.nz * cOut;
              const oz = o.nx * cOut + o.nz * sOut;
              const wx = b.cx + ox * cr;
              const wy = b.cy + o.ny * cr;
              const wz = b.cz + oz * cr;

              let ch = '#';
              let color = '#b45309';
              if (o.part === 'face') {
                ch = '@'; color = '#0f172a';
              } else if (o.part === 'ear') {
                ch = '^'; color = '#5c240c';
              } else if (o.part === 'orange') {
                ch = '@'; color = '#f97316';
              } else if (o.part === 'leaf') {
                ch = '*'; color = '#4ade80';
              } else {
                const rnx = ox * cosA - oz * sinA;
                const rnz = ox * sinA + oz * cosA;
                const lit = clamp(0.28 + (rnx * LIGHT_DIR.x + o.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z) * 0.72, 0.08, 1);
                ch = BAUBLE_RAMP[Math.min(BAUBLE_RAMP.length - 1, Math.floor(lit * BAUBLE_RAMP.length))];
                color = lit > 0.72 ? '#d97706' : (lit > 0.40 ? '#92400e' : '#5c240c');
              }
              plotPoint(wx, wy, wz, ch, color, cosA, sinA, fov, cx, cy, charAspect);
            }
          }
        } else if (currentBaubleStyle === 'tlan') {
          if (b.isDumpling) {
            // 60% Har Gow (pleated dumpling) — randomly steamed pearly-blush or crispy golden!
            const isGolden = b.isGoldenDumpling;
            const hr = r * 1.12;
            const outAng = Math.atan2(b.cz, b.cx);
            const cOut = Math.cos(outAng);
            const sOut = Math.sin(outAng);
            for (let si = 0; si < harGowOffsets.length; si++) {
              const o = harGowOffsets[si];
              const ox = o.nx * -sOut + o.nz * cOut;
              const oz = o.nx * cOut + o.nz * sOut;
              const wx = b.cx + ox * hr;
              const wy = b.cy + o.ny * hr;
              const wz = b.cz + oz * hr;

              const rnx = ox * cosA - oz * sinA;
              const rnz = ox * sinA + oz * cosA;
              const lit = clamp(0.28 + (rnx * LIGHT_DIR.x + o.ny * LIGHT_DIR.y + rnz * LIGHT_DIR.z) * 0.72, 0.08, 1);

              const ch = o.isRidge ? '~' : BAUBLE_RAMP[Math.min(BAUBLE_RAMP.length - 1, Math.floor(lit * BAUBLE_RAMP.length))];
              let color;
              if (isGolden) {
                color = o.isRidge ? '#fef08a' : (lit > 0.72 ? '#fbbf24' : (lit > 0.40 ? '#d97706' : '#92400e'));
              } else {
                color = o.isRidge ? '#ffffff' : (o.isBelly && lit < 0.72 ? '#fda4af' : (lit > 0.65 ? '#fff1f2' : '#e2e8f0'));
              }
              plotPoint(wx, wy, wz, ch, color, cosA, sinA, fov, cx, cy, charAspect);
            }
          } else {
            // Half normal glossy colorful baubles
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
        } else {
          // Default glossy colorful baubles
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
    }

    // -----------------------------------------------------------------------
    // STAGE 3C: Sculptural 3D Topper (Golden Star OR Glowing Heart for "love")
    // -----------------------------------------------------------------------
    if (animTime >= T_STAR_START) {
      const starProg = easeOutBack((animTime - T_STAR_START) / (T_STAR_END - T_STAR_START));
      const starPulse = 0.95 + 0.06 * Math.sin(animTime * 4.2);
      const scale = Math.max(0.05, starProg) * starPulse;

      const isHeartTopper = currentTopper === 'heart';
      const topPts = isHeartTopper ? heartTopPoints : starPoints;

      for (let i = 0; i < topPts.length; i++) {
        const p = topPts[i];
        const sx = p.x * scale;
        const sy = STAR_Y + (p.y - STAR_Y) * scale;
        const sz = p.z * scale;

        let ch;
        let color;
        if (isHeartTopper) {
          if (p.dist < 0.28) {
            ch = '@';
            color = '#fff1f2';
          } else if (p.dist < 0.56) {
            ch = '#';
            color = '#fb7185';
          } else if (p.dist < 0.82) {
            ch = '%';
            color = '#f43f5e';
          } else {
            ch = '♥';
            color = '#be123c';
          }
        } else if (p.dist < 0.30) {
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
    if (showWishText && animTime >= T_TEXT_SHOW && asciiTextCells.length > 0) {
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
            const nearColor = currentWeather === 'hearts'
              ? heartColorsNear[s.colorIdx % heartColorsNear.length]
              : (s.layer > 0.85 ? '#ffffff' : 'rgba(241, 245, 249, 0.85)');
            setCell(idx, 0.1, s.ch, nearColor);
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
