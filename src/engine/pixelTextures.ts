import * as THREE from 'three';

export interface PixelTextureSet {
  grass: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  rock: THREE.CanvasTexture;
  snow: THREE.CanvasTexture;
  ruins: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  metal: THREE.CanvasTexture;
  chest: THREE.CanvasTexture;
  bumpNoise: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePixelCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, rng: () => number) => void,
  seed: number,
  repeat = 1,
  isColor = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, seededRandom(seed));

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createPixelTextures(maxAnisotropy = 4): PixelTextureSet {
  const grass = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      const palette = ['#3d9954', '#47a85d', '#348749', '#53b868', '#2e7840'];
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
          ctx.fillRect(x, y, 1, 1);
        }
      }
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = rng() > 0.4 ? '#70d47e' : '#256032';
        const gx = Math.floor(rng() * 32);
        const gy = Math.floor(rng() * 30);
        ctx.fillRect(gx, gy, 1, 2);
      }
    },
    101,
    18
  );

  const sand = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      const palette = ['#e6cf8b', '#dec47b', '#ecd79b', '#d4b86a'];
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = '#c5a559';
      for (let i = 0; i < 16; i++) {
        ctx.fillRect(Math.floor(rng() * 31), Math.floor(rng() * 32), 2, 1);
      }
    },
    202,
    14
  );

  const rock = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      const palette = ['#484d57', '#383c44', '#585e6b', '#2c3037'];
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Mineral veins & bevel cracks
      ctx.fillStyle = '#6c7482';
      for (let i = 0; i < 20; i++) {
        ctx.fillRect(Math.floor(rng() * 29), Math.floor(rng() * 32), 3, 1);
      }
      ctx.fillStyle = '#202329';
      for (let i = 0; i < 10; i++) {
        ctx.fillRect(Math.floor(rng() * 28), Math.floor(rng() * 30), 4, 1);
      }
    },
    303,
    10
  );

  const snow = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      const palette = ['#e6f4fc', '#d5ebf9', '#f2faff', '#c1e1f6'];
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
          ctx.fillRect(x, y, 1, 1);
        }
      }
    },
    404,
    12
  );

  const ruins = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      ctx.fillStyle = '#c2a670';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#9e8250';
      for (let y = 7; y < 32; y += 8) {
        ctx.fillRect(0, y, 32, 1);
      }
      for (let x = 7; x < 32; x += 16) {
        ctx.fillRect(x, 0, 1, 8);
        ctx.fillRect(x + 8, 8, 1, 8);
        ctx.fillRect(x, 16, 1, 8);
        ctx.fillRect(x + 8, 24, 1, 8);
      }
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = rng() > 0.55 ? '#d4b882' : '#658b4e';
        ctx.fillRect(Math.floor(rng() * 32), Math.floor(rng() * 32), 2, 1);
      }
    },
    505,
    10
  );

  const road = makePixelCanvasTexture(
    16,
    (ctx, rng) => {
      const palette = ['#3d4452', '#343b47', '#454d5c'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(7, 2, 2, 4);
      ctx.fillRect(7, 10, 2, 4);
    },
    606,
    6
  );

  const water = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      ctx.fillStyle = '#1584ad';
      ctx.fillRect(0, 0, 32, 32);
      for (let y = 0; y < 32; y += 2) {
        for (let x = 0; x < 32; x += 2) {
          const r = rng();
          if (r > 0.68) {
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(x, y, 3, 1);
          } else if (r < 0.24) {
            ctx.fillStyle = '#0e698d';
            ctx.fillRect(x, y, 3, 1);
          }
        }
      }
      ctx.fillStyle = '#bae6fd';
      for (let i = 0; i < 14; i++) {
        ctx.fillRect(Math.floor(rng() * 28), Math.floor(rng() * 32), 4, 1);
      }
    },
    707,
    24
  );

  const wood = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      const palette = ['#7c4f2b', '#6b4222', '#8c5a32'];
      for (let y = 0; y < 32; y++) {
        ctx.fillStyle = palette[y % 3];
        ctx.fillRect(0, y, 32, 1);
        if (y % 6 === 0) {
          ctx.fillStyle = '#4e2f16';
          ctx.fillRect(0, y, 32, 1);
        }
        ctx.fillStyle = '#9a683d';
        ctx.fillRect(Math.floor(rng() * 28), y, 4, 1);
      }
    },
    808,
    2
  );

  // Rich vertical tree bark with mossy base accents
  const bark = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      const tones = ['#5a3b24', '#4b301c', '#69462b', '#3f2716'];
      for (let x = 0; x < 32; x++) {
        ctx.fillStyle = tones[x % tones.length];
        ctx.fillRect(x, 0, 1, 32);
        // Vertical fissures
        if (x % 4 === 0) {
          ctx.fillStyle = '#2d1b0e';
          for (let y = 0; y < 32; y += 3) {
            if (rng() > 0.3) ctx.fillRect(x, y, 1, 2);
          }
        }
        // Subtle lichen / moss patches
        if (rng() > 0.85) {
          ctx.fillStyle = '#4d6b3b';
          ctx.fillRect(x, Math.floor(rng() * 26), 2, 3);
        }
      }
    },
    858,
    1
  );

  // Dappled layered leaf / pine-needle foliage texture (multi-shaded for depth!)
  const foliage = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      ctx.fillStyle = '#b9ccb3';
      ctx.fillRect(0, 0, 32, 32);
      const shades = ['#d7ead0', '#f4fff0', '#97b08f', '#75916d', '#e4f5dc'];
      for (let y = 0; y < 32; y += 2) {
        for (let x = 0; x < 32; x += 2) {
          ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      // Crisp leaf highlights & shadow clusters
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = rng() > 0.5 ? '#ffffff' : '#5e7857';
        ctx.fillRect(Math.floor(rng() * 30), Math.floor(rng() * 30), 2, 2);
      }
    },
    878,
    2
  );

  const metal = makePixelCanvasTexture(
    16,
    (ctx, rng) => {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 0, 16, 16);
      ctx.strokeStyle = '#94a3b8';
      ctx.strokeRect(0.5, 0.5, 15, 15);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(2, 2, 1, 1);
      ctx.fillRect(13, 2, 1, 1);
      ctx.fillRect(2, 13, 1, 1);
      ctx.fillRect(13, 13, 1, 1);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = rng() > 0.5 ? '#e2e8f0' : '#b4c0cf';
        ctx.fillRect(Math.floor(rng() * 12) + 2, Math.floor(rng() * 12) + 2, 2, 1);
      }
    },
    909,
    1
  );

  const chest = makePixelCanvasTexture(
    16,
    (ctx) => {
      ctx.fillStyle = '#5b371b';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillRect(0, 0, 2, 16);
      ctx.fillRect(14, 0, 2, 16);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(6, 6, 4, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(7, 7, 2, 2);
    },
    1010,
    1
  );

  // Neutral grayscale micro-detail for terrain surface variation
  const bumpNoise = makePixelCanvasTexture(
    32,
    (ctx, rng) => {
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const v = 175 + Math.floor(rng() * 75);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      // Subtle grass blade / stone grain ticks
      for (let i = 0; i < 40; i++) {
        const v = 135 + Math.floor(rng() * 45);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.floor(rng() * 32), Math.floor(rng() * 31), 1, 2);
      }
    },
    1111,
    12,
    false
  );

  const sCanvas = document.createElement('canvas');
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(sCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  const all = [
    grass,
    sand,
    rock,
    snow,
    ruins,
    road,
    water,
    wood,
    bark,
    foliage,
    metal,
    chest,
    bumpNoise,
    contactShadow,
  ];
  for (const t of all) {
    t.anisotropy = Math.min(8, maxAnisotropy);
  }

  return {
    grass,
    sand,
    rock,
    snow,
    ruins,
    road,
    water,
    wood,
    bark,
    foliage,
    metal,
    chest,
    bumpNoise,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
