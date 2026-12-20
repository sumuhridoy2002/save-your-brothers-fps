// Save Your Brothers — Procedural PBR Texture Generator
import * as THREE from 'three';

function makeCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Seeded PRNG for deterministic high-res textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPBRTextures() {
  const textures = {};

  // 1. Forest Floor Albedo + Bump + Roughness
  {
    const rand = mulberry32(101);
    const [ac, actx] = makeCanvas(512);
    const [bc, bctx] = makeCanvas(512);
    const [rc, rctx] = makeCanvas(512);

    actx.fillStyle = '#485438';
    actx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#dcdcdc';
    rctx.fillRect(0, 0, 512, 512);

    // Organic blotches (moss, soil, dry pine needles)
    for (let i = 0; i < 650; i++) {
      const x = rand() * 512, y = rand() * 512, r = 6 + rand() * 26;
      const tone = rand();
      if (tone < 0.38) actx.fillStyle = `rgba(60, 74, 42, ${0.2 + rand() * 0.25})`;
      else if (tone < 0.72) actx.fillStyle = `rgba(82, 74, 52, ${0.18 + rand() * 0.22})`;
      else actx.fillStyle = `rgba(45, 58, 34, ${0.22 + rand() * 0.24})`;
      actx.beginPath();
      actx.arc(x, y, r, 0, Math.PI * 2);
      actx.fill();

      const bv = Math.floor(95 + rand() * 80);
      bctx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
      bctx.beginPath();
      bctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      bctx.fill();
    }
    // Fine grit & grass speckles
    for (let i = 0; i < 16000; i++) {
      const x = rand() * 512, y = rand() * 512;
      const s = 1 + rand() * 2.5;
      const g = Math.floor(42 + rand() * 55);
      actx.fillStyle = `rgba(${Math.floor(g * 0.82)}, ${g + 12}, ${Math.floor(g * 0.58)}, 0.35)`;
      actx.fillRect(x, y, s, s);
      const b = Math.floor(80 + rand() * 140);
      bctx.fillStyle = `rgba(${b},${b},${b},0.28)`;
      bctx.fillRect(x, y, s, s);
    }

    textures.groundMap = finalizeTexture(ac, 26, 26, true);
    textures.groundBump = finalizeTexture(bc, 26, 26, false);
    textures.groundRough = finalizeTexture(rc, 26, 26, false);
  }

  // 2. Dirt Road / Outpost Soil
  {
    const rand = mulberry32(202);
    const [ac, actx] = makeCanvas(512);
    const [bc, bctx] = makeCanvas(512);
    actx.fillStyle = '#6b5e46';
    actx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512, y = rand() * 512, r = 5 + rand() * 20;
      const v = Math.floor(78 + rand() * 38);
      actx.fillStyle = `rgba(${v + 18}, ${v + 8}, ${v - 10}, 0.24)`;
      actx.beginPath();
      actx.arc(x, y, r, 0, Math.PI * 2);
      actx.fill();
    }
    for (let i = 0; i < 9000; i++) {
      const x = rand() * 512, y = rand() * 512, s = 1 + rand() * 3;
      const d = Math.floor(60 + rand() * 75);
      actx.fillStyle = `rgba(${d + 16}, ${d + 5}, ${d - 12}, 0.3)`;
      actx.fillRect(x, y, s, s);
      const b = Math.floor(70 + rand() * 145);
      bctx.fillStyle = `rgba(${b},${b},${b},0.3)`;
      bctx.fillRect(x, y, s, s);
    }
    textures.dirtMap = finalizeTexture(ac, 4, 14, true);
    textures.dirtBump = finalizeTexture(bc, 4, 14, false);
  }

  // 3. Concrete Bunker / Jersey Barrier Texture
  {
    const rand = mulberry32(303);
    const [ac, actx] = makeCanvas(256);
    const [bc, bctx] = makeCanvas(256);
    actx.fillStyle = '#7c7e78';
    actx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
      const x = rand() * 256, y = rand() * 256;
      const v = Math.floor(96 + rand() * 58);
      actx.fillStyle = `rgba(${v},${v},${v - 4},0.22)`;
      actx.fillRect(x, y, 2, 2);
      bctx.fillStyle = `rgba(${v},${v},${v},0.3)`;
      bctx.fillRect(x, y, 2, 2);
    }
    // Formwork seams & grime streaks
    actx.strokeStyle = 'rgba(42, 44, 40, 0.35)';
    actx.lineWidth = 2;
    for (let y = 64; y < 256; y += 64) {
      actx.beginPath(); actx.moveTo(0, y); actx.lineTo(256, y); actx.stroke();
      bctx.strokeStyle = 'rgba(40,40,40,0.6)';
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(256, y); bctx.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const x = rand() * 256;
      const gr = actx.createLinearGradient(x, 0, x, 90 + rand() * 120);
      gr.addColorStop(0, 'rgba(38, 42, 32, 0.25)');
      gr.addColorStop(1, 'rgba(38, 42, 32, 0)');
      actx.fillStyle = gr;
      actx.fillRect(x, 0, 4 + rand() * 8, 180);
    }
    textures.concreteMap = finalizeTexture(ac, 2, 2, true);
    textures.concreteBump = finalizeTexture(bc, 2, 2, false);
  }

  // 4. Wood Crate / Fence Timber
  {
    const rand = mulberry32(404);
    const [ac, actx] = makeCanvas(256);
    const [bc, bctx] = makeCanvas(256);
    actx.fillStyle = '#735a3e';
    actx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const v = Math.floor((rand() - 0.5) * 26);
      actx.fillStyle = `rgb(${112 + v},${88 + v},${60 + v})`;
      actx.fillRect(0, y, 256, 2);
      const b = 128 + v * 2;
      bctx.fillStyle = `rgb(${b},${b},${b})`;
      bctx.fillRect(0, y, 256, 2);
    }
    // Plank border & diagonal brace look
    actx.strokeStyle = 'rgba(38, 28, 18, 0.55)';
    actx.lineWidth = 4;
    for (let y = 0; y <= 256; y += 64) {
      actx.beginPath(); actx.moveTo(0, y); actx.lineTo(256, y); actx.stroke();
    }
    actx.strokeRect(4, 4, 248, 248);
    textures.woodMap = finalizeTexture(ac, 1, 1, true);
    textures.woodBump = finalizeTexture(bc, 1, 1, false);
  }

  // 5. Sandbag Burlap Texture
  {
    const rand = mulberry32(505);
    const [ac, actx] = makeCanvas(256);
    const [bc, bctx] = makeCanvas(256);
    actx.fillStyle = '#8a7f63';
    actx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) {
      actx.fillStyle = 'rgba(65,58,42,0.22)';
      actx.fillRect(0, y, 256, 1);
      bctx.fillStyle = 'rgba(200,200,200,0.25)';
      bctx.fillRect(0, y, 256, 1);
    }
    for (let x = 0; x < 256; x += 4) {
      actx.fillStyle = 'rgba(55,48,36,0.18)';
      actx.fillRect(x, 0, 1, 256);
      bctx.fillStyle = 'rgba(100,100,100,0.25)';
      bctx.fillRect(x, 0, 1, 256);
    }
    for (let i = 0; i < 3000; i++) {
      const x = rand() * 256, y = rand() * 256;
      actx.fillStyle = `rgba(52,48,36,${rand() * 0.2})`;
      actx.fillRect(x, y, 3, 2);
    }
    textures.sandbagMap = finalizeTexture(ac, 2, 1, true);
    textures.sandbagBump = finalizeTexture(bc, 2, 1, false);
  }

  // 6. Military Tent Canvas
  {
    const rand = mulberry32(606);
    const [ac, actx] = makeCanvas(256);
    const [bc, bctx] = makeCanvas(256);
    actx.fillStyle = '#5c6148';
    actx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const x = rand() * 256, y = rand() * 256;
      const v = Math.floor(72 + rand() * 34);
      actx.fillStyle = `rgba(${v},${v + 5},${v - 10},0.28)`;
      actx.fillRect(x, y, 2, 2);
    }
    // Seams
    actx.strokeStyle = 'rgba(34, 38, 28, 0.45)';
    actx.lineWidth = 3;
    for (let x = 64; x < 256; x += 64) {
      actx.beginPath(); actx.moveTo(x, 0); actx.lineTo(x, 256); actx.stroke();
    }
    textures.canvasMap = finalizeTexture(ac, 2, 2, true);
    textures.canvasBump = finalizeTexture(bc, 2, 2, false);
  }

  // 7. Helipad Extraction Decal
  {
    const [c, ctx] = makeCanvas(512);
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = '#333b35';
    ctx.beginPath();
    ctx.arc(256, 256, 240, 0, Math.PI * 2);
    ctx.fill();

    // Outer tactical ring
    ctx.strokeStyle = '#c8e49c';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 256, 212, 0, Math.PI * 2);
    ctx.stroke();

    // Dashed inner circle
    ctx.strokeStyle = 'rgba(200, 228, 156, 0.65)';
    ctx.lineWidth = 8;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.arc(256, 256, 174, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Bold 'H'
    ctx.fillStyle = '#d8e8b8';
    ctx.fillRect(172, 152, 34, 208);
    ctx.fillRect(306, 152, 34, 208);
    ctx.fillRect(172, 238, 168, 36);

    textures.helipadMap = finalizeTexture(c, 1, 1, true);
  }

  // 8. Soft Particle Sprite (smoke / muzzle / dust)
  {
    const [c, ctx] = makeCanvas(128);
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    textures.smokeMap = new THREE.CanvasTexture(c);
  }

  return textures;
}

export function disposeTextures(textures) {
  for (const key of Object.keys(textures)) {
    textures[key]?.dispose?.();
  }
}
