import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface SwappableCharacterHandle {
  root: THREE.Group;
  update: (elapsed: number, dt: number, lerpX: number, lerpY: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

const DEG_TO_RAD = Math.PI / 180;
const MAX_YAW = 15 * DEG_TO_RAD;
const MAX_PITCH = 10 * DEG_TO_RAD;

/**
 * ============================================================================
 * SWAP-IN OPTION A: CUSTOM 3D `.GLB` / `.GLTF` MODEL LOADER
 * ============================================================================
 * Pass `{ type: 'glb', url: '/models/your-character.glb' }` to `<Hero3DCanvas />`.
 *
 * Automatically:
 * 1. Loads the GLB via Three.js `GLTFLoader`
 * 2. Normalizes height (~2.75 world units) and pivots bottom-center onto y = 0
 * 3. Plays embedded idle animations if present via `THREE.AnimationMixer`
 * 4. Discovers `Head` / `Neck` / `Spine` bones (if rigged) so the character's head
 *    tracks the cursor up to ±15° Y / ±10° X; otherwise tilts the entire model smoothly
 */
export async function loadGlbCharacter(
  url: string,
  castShadow: boolean,
  customScale = 1,
): Promise<SwappableCharacterHandle> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  const root = new THREE.Group();
  root.name = 'CustomGlbCharacterRoot';

  const modelPivot = new THREE.Group();
  root.add(modelPivot);

  const model = gltf.scene;
  model.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    }
  });

  // Auto-normalize size and ground bottom-center at y = 0
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const targetHeight = 2.85 * customScale;
  const scaleFactor = targetHeight / maxDim;

  model.scale.setScalar(scaleFactor);
  model.position.set(
    -center.x * scaleFactor,
    -box.min.y * scaleFactor,
    -center.z * scaleFactor,
  );
  modelPivot.add(model);

  // Play embedded animations if available
  let mixer: THREE.AnimationMixer | null = null;
  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(gltf.animations[0]);
    action.play();
  }

  // Optional rigged head/neck bone discovery for realistic look-at tracking
  const headBone =
    model.getObjectByName('Head') ||
    model.getObjectByName('head') ||
    model.getObjectByName('mixamorigHead') ||
    model.getObjectByName('Neck') ||
    null;

  const baseHeadRotX = headBone ? headBone.rotation.x : 0;
  const baseHeadRotY = headBone ? headBone.rotation.y : 0;

  return {
    root,
    update: (elapsed, dt, lerpX, lerpY, reducedMotion) => {
      if (mixer && !reducedMotion) {
        mixer.update(dt);
      }
      if (reducedMotion) {
        root.position.set(0, 0, 0);
        modelPivot.rotation.set(0, 0, 0);
        return;
      }

      root.position.x = lerpX * 0.22;
      root.position.y = -lerpY * 0.1;

      const breath = 1 + Math.sin(elapsed * 2.0) * 0.015;
      modelPivot.scale.set(1, breath, 1);

      if (headBone) {
        modelPivot.rotation.y = lerpX * (MAX_YAW * 0.45);
        modelPivot.rotation.x = lerpY * (MAX_PITCH * 0.35);
        headBone.rotation.y = baseHeadRotY + lerpX * (MAX_YAW * 0.65);
        headBone.rotation.x = baseHeadRotX + lerpY * (MAX_PITCH * 0.65);
      } else {
        modelPivot.rotation.y = lerpX * MAX_YAW;
        modelPivot.rotation.x = lerpY * MAX_PITCH;
      }
    },
    dispose: () => {
      if (mixer) mixer.stopAllAction();
      model.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });
    },
  };
}

/**
 * ============================================================================
 * SWAP-IN OPTION B: ANIMATED CHARACTER VIDEO (CHROMA / WHITE-BACKDROP KEY)
 * ============================================================================
 * Embeds the user's attached local video asset (or any custom white-background
 * turnaround `.mp4` / `.webm`) directly in 3D space on a subtly curved card
 * with a real-time GLSL white-key removal shader so it blends seamlessly over
 * the daytime sky and grassy hill with smooth 3D cursor tracking.
 */
export function createVideoCharacterCard(url: string): SwappableCharacterHandle {
  const root = new THREE.Group();
  root.name = 'VideoCharacterRoot';

  const cardPivot = new THREE.Group();
  root.add(cardPivot);

  const video = document.createElement('video');
  video.src = url;
  video.crossOrigin = 'anonymous';
  video.loop = true;
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.preload = 'auto';
  video.play().catch(() => {
    // Autoplay may wait for first gesture on strict browsers; retry on pointerdown
    const resume = () => {
      video.play().catch(() => {});
      window.removeEventListener('pointerdown', resume);
    };
    window.addEventListener('pointerdown', resume, { once: true });
  });

  const videoTex = new THREE.VideoTexture(video);
  videoTex.colorSpace = THREE.SRGBColorSpace;
  videoTex.minFilter = THREE.LinearFilter;
  videoTex.magFilter = THREE.LinearFilter;

  // Gently curved 3D card matching the 686x598 aspect ratio (~1.147)
  const width = 3.55;
  const height = 3.1;
  const geo = new THREE.PlaneGeometry(width, height, 24, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Subtle cylindrical curve for 3D depth volume when tilting
    const curveZ = -0.14 * (x * x) / ((width * 0.5) * (width * 0.5));
    pos.setZ(i, curveZ);
  }
  geo.computeVertexNormals();

  const uniforms = {
    uMap: { value: videoTex },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };

  // Real-time GLSL white-background removal shader with smooth edge feathering
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec2 uPointer;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        vec3 col = tex.rgb;

        // Compute whiteness (high luminance + very low chroma saturation)
        float maxC = max(max(col.r, col.g), col.b);
        float minC = min(min(col.r, col.g), col.b);
        float sat = maxC - minC;
        float lum = dot(col, vec3(0.299, 0.587, 0.114));

        // Soft luma/saturation key to cleanly strip pure-white studio backdrop
        float whiteKey = smoothstep(0.82, 0.95, lum) * (1.0 - smoothstep(0.03, 0.16, sat));
        float alpha = 1.0 - whiteKey;

        // Trim faint bottom-right studio watermark area cleanly
        float wmMask = step(0.56, vUv.x) * step(vUv.y, 0.12) * smoothstep(0.62, 0.85, lum);
        alpha *= (1.0 - wmMask);

        // Soft edge fade near card borders so no rectangular frame ever appears
        float borderFade =
          smoothstep(0.0, 0.03, vUv.x) *
          smoothstep(1.0, 0.97, vUv.x) *
          smoothstep(0.0, 0.03, vUv.y) *
          smoothstep(1.0, 0.97, vUv.y);
        alpha *= borderFade;

        if (alpha < 0.02) discard;

        // De-spill faint white halo along silhouette fringe + subtle sunlit rim highlight
        float fringe = smoothstep(0.15, 0.85, alpha);
        col = mix(col * 0.84, col, fringe);
        float rimLight = (1.0 - fringe) * 0.18 + max(0.0, dot(normalize(vUv - 0.5), normalize(uPointer + vec2(0.001)))) * 0.05;
        col += vec3(0.95, 0.98, 1.0) * rimLight * 0.35;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, height * 0.5 - 0.08, 0.15);
  cardPivot.add(mesh);

  return {
    root,
    update: (elapsed, _dt, lerpX, lerpY, reducedMotion) => {
      if (reducedMotion) {
        root.position.set(0, 0, 0);
        cardPivot.rotation.set(0, 0, 0);
        return;
      }

      uniforms.uPointer.value.set(lerpX, lerpY);

      root.position.x = lerpX * 0.24;
      root.position.y = -lerpY * 0.11;

      const breath = 1 + Math.sin(elapsed * 1.9) * 0.014;
      cardPivot.scale.set(breath, breath, 1);
      cardPivot.rotation.y = lerpX * MAX_YAW;
      cardPivot.rotation.x = lerpY * MAX_PITCH;
      cardPivot.rotation.z = -lerpX * 0.04;
    },
    dispose: () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
      videoTex.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * ============================================================================
 * SWAP-IN OPTION C: TRANSPARENT PNG + OPTIONAL DEPTH-MAP 2.5D CHARACTER
 * ============================================================================
 * Pass `{ type: 'image', url: '/images/mascot.png', depthMapUrl?: '/images/depth.png' }`
 * to `<Hero3DCanvas />`. When `depthMapUrl` is provided, a custom GLSL parallax
 * displacement shader shifts foreground features relative to the cursor.
 */
export async function createImageCharacterCard(
  imageUrl: string,
  depthMapUrl?: string,
): Promise<SwappableCharacterHandle> {
  const loader = new THREE.TextureLoader();
  const colorTex = await loader.loadAsync(imageUrl);
  colorTex.colorSpace = THREE.SRGBColorSpace;

  const depthTex = depthMapUrl ? await loader.loadAsync(depthMapUrl) : null;

  const img = colorTex.image as HTMLImageElement | undefined;
  const aspect = img && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
  const height = 3.05;
  const width = Math.min(4.2, Math.max(1.8, height * aspect));

  const root = new THREE.Group();
  root.name = 'LayeredImageCharacterRoot';
  const cardPivot = new THREE.Group();
  root.add(cardPivot);

  const geo = new THREE.PlaneGeometry(width, height, 16, 16);
  const uniforms = {
    uMap: { value: colorTex },
    uDepthMap: { value: depthTex },
    uHasDepth: { value: depthTex ? 1.0 : 0.0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform sampler2D uDepthMap;
      uniform float uHasDepth;
      uniform vec2 uPointer;
      varying vec2 vUv;

      void main() {
        vec2 uv = vUv;
        if (uHasDepth > 0.5) {
          float depth = texture2D(uDepthMap, vUv).r;
          uv += uPointer * (depth - 0.5) * 0.035;
        }
        vec4 col = texture2D(uMap, uv);
        if (col.a < 0.04) discard;
        gl_FragColor = col;
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, height * 0.5, 0.12);
  cardPivot.add(mesh);

  return {
    root,
    update: (elapsed, _dt, lerpX, lerpY, reducedMotion) => {
      if (reducedMotion) {
        root.position.set(0, 0, 0);
        cardPivot.rotation.set(0, 0, 0);
        return;
      }
      uniforms.uPointer.value.set(lerpX, lerpY);
      root.position.x = lerpX * 0.23;
      root.position.y = -lerpY * 0.1;
      const breath = 1 + Math.sin(elapsed * 2.0) * 0.015;
      cardPivot.scale.set(breath, breath, 1);
      cardPivot.rotation.y = lerpX * MAX_YAW;
      cardPivot.rotation.x = lerpY * MAX_PITCH;
    },
    dispose: () => {
      colorTex.dispose();
      depthTex?.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
