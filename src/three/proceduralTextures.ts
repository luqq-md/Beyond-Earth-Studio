import * as THREE from 'three';

export interface FurTextureSet {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface MeadowTextureSet {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates tactile, plush fleece/fur textures procedurally on HTML5 Canvas
 * so the 3D Yeti mascot has genuine soft fur grain with zero external image fetches.
 */
export function createFurTextures(maxAnisotropy: number): FurTextureSet {
  const size = 512;
  const rand = seededRandom(4219);

  // 1. Albedo Map (warm snow cream with subtle sky-tinted fleece shadows)
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  aCtx.fillStyle = '#f3f6fb';
  aCtx.fillRect(0, 0, size, size);

  // Soft cloudy wool mottling
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 34;
    const g = aCtx.createRadialGradient(x, y, 1, x, y, r);
    const cool = rand() > 0.5;
    g.addColorStop(0, cool ? 'rgba(218, 232, 248, 0.24)' : 'rgba(255, 253, 248, 0.32)');
    g.addColorStop(1, 'rgba(243, 246, 251, 0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Directional soft fur strands
  aCtx.lineCap = 'round';
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 14;
    const drift = (rand() - 0.5) * 4;
    const bright = rand() > 0.42;
    aCtx.strokeStyle = bright
      ? `rgba(255, 255, 255, ${0.22 + rand() * 0.28})`
      : `rgba(192, 211, 232, ${0.18 + rand() * 0.22})`;
    aCtx.lineWidth = 1.2 + rand() * 2.1;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.quadraticCurveTo(x + drift * 0.5, y + len * 0.5, x + drift, y + len);
    aCtx.stroke();
  }

  // 2. Bump Map (linear data map for plush tufted micro-relief)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  bCtx.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 15;
    const drift = (rand() - 0.5) * 4;
    const lum = Math.floor(90 + rand() * 140);
    bCtx.strokeStyle = `rgba(${lum}, ${lum}, ${lum}, 0.45)`;
    bCtx.lineWidth = 1.5 + rand() * 2.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + drift, y + len);
    bCtx.stroke();
  }

  // 3. Roughness Map (linear data map keeping fur matte 0.82 - 0.96)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#e4e4e4';
  rCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 700; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    const v = Math.floor(205 + rand() * 44);
    rCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.35)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(3, 3);
  albedoMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  roughnessMap.anisotropy = maxAnisotropy;

  return {
    albedoMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates sunlit alpine meadow grass textures procedurally for the foreground hill.
 */
export function createGrassHillTextures(maxAnisotropy: number): MeadowTextureSet {
  const size = 512;
  const rand = seededRandom(8841);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const baseGrad = aCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#58b847');
  baseGrad.addColorStop(0.5, '#46a33a');
  baseGrad.addColorStop(1, '#2f7f2b');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  // Sunlit organic patches across the meadow
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 52;
    const g = aCtx.createRadialGradient(x, y, 2, x, y, r);
    const sunlit = rand() > 0.45;
    g.addColorStop(0, sunlit ? 'rgba(134, 214, 72, 0.25)' : 'rgba(34, 102, 42, 0.24)');
    g.addColorStop(1, 'rgba(70, 163, 58, 0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Painted grass blade micro-texture
  aCtx.lineCap = 'round';
  for (let i = 0; i < 3400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 5 + rand() * 11;
    const lean = (rand() - 0.5) * 4;
    const palette = ['#7ad855', '#52b243', '#368d30', '#96e65c', '#296f28'];
    aCtx.strokeStyle = palette[Math.floor(rand() * palette.length)];
    aCtx.globalAlpha = 0.26 + rand() * 0.28;
    aCtx.lineWidth = 1 + rand() * 1.4;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + lean, y - h);
    aCtx.stroke();
  }
  aCtx.globalAlpha = 1;

  // Linear bump map for turf depth
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = Math.floor(80 + rand() * 150);
    bCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.35)`;
    bCtx.fillRect(x, y, 2, 7);
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(6, 6);
  albedoMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);
  bumpMap.anisotropy = maxAnisotropy;

  return {
    albedoMap,
    bumpMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates a soft radial ambient occlusion contact shadow texture
 * so the hero mascot sits firmly grounded on the grassy hill.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(14, 48, 22, 0.58)');
  grad.addColorStop(0.5, 'rgba(18, 58, 26, 0.28)');
  grad.addColorStop(1, 'rgba(18, 58, 26, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
