import * as THREE from 'three';
import { createGrassHillTextures, MeadowTextureSet } from './proceduralTextures';

interface DriftingCloud {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  bobPhase: number;
  wrapSpan: number;
}

export interface DaytimeEnvironment {
  farLayer: THREE.Group;
  foregroundLayer: THREE.Group;
  motes: THREE.Points;
  update: (elapsed: number, dt: number, lerpX: number, lerpY: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

/**
 * Analytical hill surface height so the hero mascot, contact shadow, grass blades,
 * and wildflowers sit flush on the rolling alpine hill with zero floating.
 */
export function getHillHeightAt(x: number, z: number): number {
  const crown = 1.12 * Math.exp(-(x * x) * 0.036 - (z * z) * 0.048);
  const undulation = Math.sin(x * 0.42 + 0.4) * Math.cos(z * 0.35) * 0.14;
  return crown + undulation - 1.12; // Exact 0.0 at center crest (0, 0)
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Builds the 3-depth-layer daytime world:
 * - Far Layer (`farLayer`): Procedural azure-to-mist sky dome + soft sunlit 3D clouds
 *   (moves opposite to cursor at 0.3x speed with >= 1.08 scale buffer).
 * - Foreground Layer (`foregroundLayer`): Rolling sunlit grassy hill + GPU wind-swaying
 *   instanced grass blades & alpine daisies (moves at 1.2x speed for strong depth).
 */
export function createDaytimeEnvironment(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): DaytimeEnvironment {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const meadowTextures: MeadowTextureSet = createGrassHillTextures(maxAnisotropy);
  const rand = seededRand(90210);

  // =========================================================================
  // 1. FAR LAYER: BRIGHT DAYTIME SKY DOME + DRIFTING 3D CLOUDS (0.3x reverse)
  // =========================================================================
  const farLayer = new THREE.Group();
  farLayer.name = 'FarSkyCloudLayer';
  // Scaled 1.08+ so edges never appear during parallax translation
  farLayer.scale.setScalar(1.08);

  const skyGeo = trackGeo(new THREE.SphereGeometry(52, 32, 24));
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#277ce6') },
    uMidColor: { value: new THREE.Color('#69bcf8') },
    uHorizonColor: { value: new THREE.Color('#dff4ff') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.56, -0.68).normalize() },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;

        void main() {
          float h = clamp(vWorldDir.y * 0.9 + 0.16, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.42, h));
          col = mix(col, uTopColor, smoothstep(0.36, 0.95, h));

          // Soft warm daytime sun halo
          float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
          col += vec3(1.0, 0.96, 0.86) * pow(sunAmt, 14.0) * 0.32;
          col += vec3(1.0, 0.98, 0.92) * pow(sunAmt, 90.0) * 0.45;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  farLayer.add(skyDome);

  // Soft sunlit 3D puffy cloud clusters
  const cloudPuffGeo = trackGeo(new THREE.SphereGeometry(1.0, 18, 14));
  const cloudTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      emissive: 0xdcefff,
      emissiveIntensity: 0.28,
    }),
  );
  const cloudUnderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8ecfc,
      roughness: 0.98,
      metalness: 0.0,
      emissive: 0xb7dcf8,
      emissiveIntensity: 0.22,
    }),
  );

  const cloudConfigs: Array<{ x: number; y: number; z: number; scale: number; speed: number }> = [
    { x: -11.5, y: 4.8, z: -15.5, scale: 1.55, speed: 0.16 },
    { x: -4.2, y: 5.9, z: -18.5, scale: 1.9, speed: 0.11 },
    { x: 5.8, y: 5.2, z: -16.0, scale: 1.75, speed: 0.14 },
    { x: 13.0, y: 4.2, z: -14.5, scale: 1.45, speed: 0.18 },
    { x: -8.2, y: 2.8, z: -13.2, scale: 1.15, speed: 0.21 },
    { x: 9.6, y: 2.5, z: -12.6, scale: 1.25, speed: 0.19 },
    { x: 0.6, y: 4.1, z: -21.0, scale: 2.25, speed: 0.09 },
    { x: -16.0, y: 3.6, z: -17.0, scale: 1.6, speed: 0.13 },
    { x: 17.5, y: 5.6, z: -19.0, scale: 1.8, speed: 0.12 },
  ];

  const clouds: DriftingCloud[] = cloudConfigs.map((cfg, idx) => {
    const cGroup = new THREE.Group();
    cGroup.position.set(cfg.x, cfg.y, cfg.z);
    cGroup.scale.setScalar(cfg.scale);

    // 5-7 overlapping puffs per cloud cluster for organic cumulus volume
    const puffOffsets: Array<[number, number, number, number, number, number, boolean]> = [
      [0, 0.22, 0, 1.18, 0.86, 0.85, true],
      [-0.95, 0.02, 0.12, 0.88, 0.68, 0.72, true],
      [0.98, 0.04, -0.08, 0.94, 0.72, 0.76, true],
      [-0.44, 0.42, -0.14, 0.76, 0.68, 0.68, true],
      [0.48, 0.36, 0.1, 0.72, 0.62, 0.65, true],
      [-0.25, -0.22, 0.16, 1.05, 0.44, 0.72, false],
      [0.42, -0.2, -0.1, 0.95, 0.42, 0.68, false],
    ];

    puffOffsets.forEach(([px, py, pz, sx, sy, sz, isTop]) => {
      const puff = new THREE.Mesh(cloudPuffGeo, isTop ? cloudTopMat : cloudUnderMat);
      puff.position.set(px, py, pz);
      puff.scale.set(sx, sy, sz);
      cGroup.add(puff);
    });

    farLayer.add(cGroup);
    return {
      group: cGroup,
      baseX: cfg.x,
      baseY: cfg.y,
      baseZ: cfg.z,
      speed: cfg.speed,
      bobPhase: idx * 1.17,
      wrapSpan: 24,
    };
  });

  // =========================================================================
  // 2. FOREGROUND LAYER: ROLLING GRASSY HILL + INSTANCED GRASS & FLOWERS (1.2x)
  // =========================================================================
  const foregroundLayer = new THREE.Group();
  foregroundLayer.name = 'ForegroundGrassyHillLayer';

  // Rolling sunlit meadow hill mesh extending smoothly toward the horizon
  const hillGeo = trackGeo(new THREE.PlaneGeometry(36, 28, 72, 56));
  hillGeo.rotateX(-Math.PI / 2);
  const hillPos = hillGeo.attributes.position;
  for (let i = 0; i < hillPos.count; i++) {
    const x = hillPos.getX(i);
    const z = hillPos.getZ(i);
    const y = getHillHeightAt(x, z);
    hillPos.setY(i, y);
  }
  hillGeo.computeVertexNormals();

  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x62be4b,
      map: meadowTextures.albedoMap,
      bumpMap: meadowTextures.bumpMap,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.receiveShadow = true;
  foregroundLayer.add(hillMesh);

  // Secondary distant rolling sunlit hill ridge for lush outdoor perimeter depth
  const backRidgeGeo = trackGeo(new THREE.SphereGeometry(14, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.45));
  const backRidgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x54a852,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const backRidgeLeft = new THREE.Mesh(backRidgeGeo, backRidgeMat);
  backRidgeLeft.position.set(-10.5, -6.2, -11.5);
  backRidgeLeft.scale.set(1.35, 0.42, 0.7);
  foregroundLayer.add(backRidgeLeft);

  const backRidgeRight = new THREE.Mesh(backRidgeGeo, backRidgeMat);
  backRidgeRight.position.set(11.0, -6.6, -12.2);
  backRidgeRight.scale.set(1.45, 0.4, 0.72);
  foregroundLayer.add(backRidgeRight);

  // GPU-animated wind uniform shared by instanced grass blades & wildflowers
  const windUniform = { value: 0 };

  // Tapered grass blade geometry pivoted at bottom-center (y = 0)
  const bladeGeo = trackGeo(new THREE.ConeGeometry(0.036, 0.46, 3, 2));
  bladeGeo.translate(0, 0.23, 0);

  const bladeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  bladeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader =
      'uniform float uWindTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float hFactor = clamp(position.y / 0.46, 0.0, 1.0);
        float sway = sin(uWindTime * 1.9 + instanceMatrix[3][0] * 0.9 + instanceMatrix[3][2] * 0.7) * 0.095;
        transformed.x += sway * hFactor * hFactor;
        transformed.z += cos(uWindTime * 1.4 + instanceMatrix[3][0] * 0.6) * 0.04 * hFactor * hFactor;
        `,
      );
  };

  const bladeCount = isSoftwareGl ? 420 : 680;
  const grassInstanced = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
  grassInstanced.receiveShadow = true;
  grassInstanced.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const grassColor = new THREE.Color();
  const grassPalette = ['#4eb542', '#64cb48', '#78da52', '#3f9c37', '#8ce45c'];

  for (let i = 0; i < bladeCount; i++) {
    // Concentrate blades across foreground & mid-slope while keeping mascot footprint tidy
    const angle = rand() * Math.PI * 2;
    const radius = 0.75 + Math.pow(rand(), 0.72) * 8.4;
    const x = Math.cos(angle) * radius * 1.28;
    const z = Math.sin(angle) * radius * 0.85 + 0.9;
    const y = getHillHeightAt(x, z);

    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.24,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.22,
    );
    const s = 0.78 + rand() * 0.55;
    dummy.scale.set(s, s * (0.85 + rand() * 0.4), s);
    dummy.updateMatrix();
    grassInstanced.setMatrixAt(i, dummy.matrix);

    grassColor.set(grassPalette[Math.floor(rand() * grassPalette.length)]);
    grassInstanced.setColorAt(i, grassColor);
  }
  grassInstanced.instanceMatrix.needsUpdate = true;
  if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true;
  grassInstanced.computeBoundingSphere();
  foregroundLayer.add(grassInstanced);

  // Tiny sunlit alpine daisies scattered softly on the hill
  const flowerGeo = trackGeo(new THREE.OctahedronGeometry(0.052, 1));
  flowerGeo.scale(1.0, 0.45, 1.0);
  const flowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.0,
    }),
  );

  const flowerCount = 64;
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  flowers.frustumCulled = false;
  const flowerColors = ['#ffffff', '#fff8d4', '#e8ffd6', '#d8f4ff'];
  for (let i = 0; i < flowerCount; i++) {
    const x = (rand() - 0.5) * 12.5;
    const z = -1.8 + rand() * 6.4;
    if (Math.hypot(x, z) < 1.1) continue;
    const y = getHillHeightAt(x, z);
    dummy.position.set(x, y + 0.05, z);
    dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    const s = 0.75 + rand() * 0.55;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    grassColor.set(flowerColors[Math.floor(rand() * flowerColors.length)]);
    flowers.setColorAt(i, grassColor);
  }
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  flowers.computeBoundingSphere();
  foregroundLayer.add(flowers);

  // =========================================================================
  // 3. FLOATING DAYTIME SUNLIGHT MOTES
  // =========================================================================
  const moteCount = 48;
  const motePositions = new Float32Array(moteCount * 3);
  const moteBasePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const x = (rand() - 0.5) * 11;
    const y = 0.4 + rand() * 4.4;
    const z = -3.0 + rand() * 6.5;
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;
    moteBasePositions[i * 3] = x;
    moteBasePositions[i * 3 + 1] = y;
    moteBasePositions[i * 3 + 2] = z;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xfffce0,
      size: 0.055,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  const motes = new THREE.Points(moteGeo, moteMat);

  return {
    farLayer,
    foregroundLayer,
    motes,
    update: (elapsed, dt, lerpX, lerpY, reducedMotion) => {
      // Far Layer (Sky & Clouds): Opposite cursor direction at 0.3x speed
      const farParallaxX = reducedMotion ? 0 : -lerpX * 0.42;
      const farParallaxY = reducedMotion ? 0 : lerpY * 0.22;
      farLayer.position.x = farParallaxX;
      farLayer.position.y = farParallaxY;

      // Foreground Layer (Grassy Hill): Same direction at 1.2x speed for strong depth
      const fgParallaxX = reducedMotion ? 0 : lerpX * 0.36;
      const fgParallaxY = reducedMotion ? 0 : -lerpY * 0.14;
      foregroundLayer.position.x = fgParallaxX;
      foregroundLayer.position.y = fgParallaxY;

      if (reducedMotion) return;

      // Soft horizontal drift on 3D clouds
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.baseX += c.speed * dt;
        if (c.baseX > c.wrapSpan) {
          c.baseX = -c.wrapSpan;
        }
        c.group.position.x = c.baseX;
        c.group.position.y = c.baseY + Math.sin(elapsed * 0.45 + c.bobPhase) * 0.12;
      }

      // Wind time for GPU-swaying grass blades
      windUniform.value = elapsed;

      // Subtle floating sunlit pollen motes
      const attr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const bx = moteBasePositions[i * 3];
        const by = moteBasePositions[i * 3 + 1];
        const bz = moteBasePositions[i * 3 + 2];
        attr.setXYZ(
          i,
          bx + Math.sin(elapsed * 0.4 + i) * 0.22 - lerpX * 0.18,
          by + Math.cos(elapsed * 0.55 + i * 1.3) * 0.16 + lerpY * 0.08,
          bz,
        );
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      meadowTextures.dispose();
    },
  };
}
