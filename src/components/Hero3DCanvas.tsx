import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createDaytimeEnvironment, getHillHeightAt } from '../three/environment';
import { createContactShadowTexture } from '../three/proceduralTextures';
import { createYetiMascot, updateYetiRig, YetiRig } from '../three/yetiMascot';
import {
  createImageCharacterCard,
  createVideoCharacterCard,
  loadGlbCharacter,
  SwappableCharacterHandle,
} from '../three/customCharacterLoader';
import { CharacterSource, PointerFrameData } from '../types/hero';

export interface Hero3DCanvasProps {
  /**
   * Swap-in prop to replace the default 3D fluffy yeti with:
   * - `{ type: 'yeti' }` -> Procedural rigged 3D fluffy yeti mascot
   * - `{ type: 'video', url: '/assets/...' }` -> Chroma-keyed video turnaround in 3D space
   * - `{ type: 'glb', url: '/models/character.glb' }` -> Custom 3D .glb / .gltf file
   * - `{ type: 'image', url: '/images/character.png', depthMapUrl?: '...' }` -> Transparent PNG / depth map
   * - `{ type: 'spline', url: 'https://my.spline.design/...' }` -> Embedded Spline 3D scene
   */
  characterSource: CharacterSource;
  /** Optional active nav section used to gently shift camera framing */
  activeSection?: string;
  /** Lightweight per-frame callback (called inside rAF, zero React re-renders) */
  onPointerFrame?: (data: PointerFrameData) => void;
  /** Fires when a custom GLB or image fails to load */
  onLoadError?: (message: string | null) => void;
  /** Reports detected software WebGL state so overlays can adapt blur cost */
  onSoftwareGlDetected?: (isSoftware: boolean) => void;
  /** Optional desktop horizontal offset so mascot frames cleanly beside left-aligned hero text */
  mascotShiftX?: number;
}

/**
 * Detects software WebGL rasterizers (SwiftShader, llvmpipe, WARP) purely from
 * the WebGL2 renderer string so rendering cost adapts without changing scene content.
 */
function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// Frame-rate independent lerp constant matching `current += (target - current) * 0.06` at 60fps:
// 1 - exp(-3.71 * (1/60)) ≈ 0.06
const POINTER_LERP_RATE = 3.71;

export function Hero3DCanvas({
  characterSource,
  activeSection = 'device',
  onPointerFrame,
  onLoadError,
  onSoftwareGlDetected,
  mascotShiftX = 0.28,
}: Hero3DCanvasProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [loadingAsset, setLoadingAsset] = useState(false);

  // Store latest callbacks and reactive props in refs so React UI updates never reset WebGL
  const onPointerFrameRef = useRef(onPointerFrame);
  onPointerFrameRef.current = onPointerFrame;
  const onLoadErrorRef = useRef(onLoadError);
  onLoadErrorRef.current = onLoadError;
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;

  // Bridge to hot-swap characters without recreating the WebGLRenderer
  const swapCharacterRef = useRef<((source: CharacterSource) => void) | null>(null);

  useEffect(() => {
    // Spline mode renders an iframe overlay instead of WebGL character mesh
    if (characterSource.type === 'spline') return;

    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const isSoftwareGl = detectSoftwareWebGL();
    onSoftwareGlDetected?.(isSoftwareGl);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: isSoftwareGl,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mountEl.clientWidth || window.innerWidth, mountEl.clientHeight || window.innerHeight);

    const domEl = renderer.domElement;
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    mountEl.innerHTML = '';
    mountEl.appendChild(domEl);

    // WebGL context loss safety
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      renderer.setSize(mountEl.clientWidth || window.innerWidth, mountEl.clientHeight || window.innerHeight);
    };
    domEl.addEventListener('webglcontextlost', handleContextLost);
    domEl.addEventListener('webglcontextrestored', handleContextRestored);

    // Scene & horizon-matched fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7ec9fa');
    scene.fog = new THREE.Fog('#c8ebff', 17, 46);

    // Camera framed for balanced daytime hero composition with generous sky headroom below the top nav
    const width = mountEl.clientWidth || window.innerWidth;
    const height = mountEl.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 120);
    const baseCamX = 0.0;
    const baseCamY = 2.02;
    const baseCamZ = 7.75;
    camera.position.set(baseCamX, baseCamY, baseCamZ);
    camera.lookAt(0.05, 1.5, 0);

    // Mandatory procedural studio RoomEnvironment IBL (keeps eyes, brass charm, and horns luminous)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.52;
    pmremGenerator.dispose();

    // Balanced 3-Point Outdoor Daytime Lighting (warm sun key + cool sky/meadow hemisphere + rim)
    const hemiLight = new THREE.HemisphereLight(0xbce4ff, 0x4ca642, 1.18);
    hemiLight.position.set(0, 20, 0);
    scene.add(hemiLight);

    const sunKey = new THREE.DirectionalLight(0xfff5e0, 1.95);
    sunKey.position.set(6.5, 11.5, 7.2);
    if (!isSoftwareGl) {
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.width = 1024;
      sunKey.shadow.mapSize.height = 1024;
      sunKey.shadow.camera.near = 1;
      sunKey.shadow.camera.far = 28;
      sunKey.shadow.camera.left = -5.5;
      sunKey.shadow.camera.right = 5.5;
      sunKey.shadow.camera.top = 5.5;
      sunKey.shadow.camera.bottom = -5.5;
      sunKey.shadow.bias = -0.0005;
      sunKey.shadow.normalBias = 0.02;
    }
    scene.add(sunKey);

    const skyRim = new THREE.DirectionalLight(0xbce8ff, 0.85);
    skyRim.position.set(-6.0, 5.2, -5.5);
    scene.add(skyRim);

    const maxAnisotropy = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Build 3-layer daytime sky, drifting clouds, and rolling grassy hill
    const environment = createDaytimeEnvironment(maxAnisotropy, isSoftwareGl);
    scene.add(environment.farLayer);
    scene.add(environment.foregroundLayer);
    scene.add(environment.motes);

    // Character stage anchored to hill crest (y = getHillHeightAt(0, 0) === 0)
    const characterAnchor = new THREE.Group();
    characterAnchor.position.set(0.28, getHillHeightAt(0.28, 0.15), 0.15);
    scene.add(characterAnchor);

    // Grounded soft radial contact shadow sitting just above hill surface (no Z-fighting)
    const contactShadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.PlaneGeometry(2.55, 2.05);
    contactShadowGeo.rotateX(-Math.PI / 2);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.position.set(0, 0.035, 0.06);
    characterAnchor.add(contactShadow);

    // Character slot state (swappable at runtime without destroying WebGLRenderer)
    let yetiRig: YetiRig | null = null;
    let customChar: SwappableCharacterHandle | null = null;
    let swapRequestId = 0;

    const clearActiveCharacter = () => {
      if (yetiRig) {
        characterAnchor.remove(yetiRig.root);
        yetiRig.dispose();
        yetiRig = null;
      }
      if (customChar) {
        characterAnchor.remove(customChar.root);
        customChar.dispose();
        customChar = null;
      }
    };

    const mountCharacterSource = async (source: CharacterSource) => {
      const reqId = ++swapRequestId;
      onLoadErrorRef.current?.(null);

      if (source.type === 'yeti') {
        clearActiveCharacter();
        yetiRig = createYetiMascot(maxAnisotropy, !isSoftwareGl);
        characterAnchor.add(yetiRig.root);
        setLoadingAsset(false);
        return;
      }

      if (source.type === 'video') {
        clearActiveCharacter();
        customChar = createVideoCharacterCard(source.url);
        characterAnchor.add(customChar.root);
        setLoadingAsset(false);
        return;
      }

      if (source.type === 'glb') {
        setLoadingAsset(true);
        try {
          const loaded = await loadGlbCharacter(source.url, !isSoftwareGl, source.scale ?? 1);
          if (reqId !== swapRequestId) {
            loaded.dispose();
            return;
          }
          clearActiveCharacter();
          customChar = loaded;
          characterAnchor.add(customChar.root);
          setLoadingAsset(false);
        } catch {
          if (reqId === swapRequestId) {
            setLoadingAsset(false);
            onLoadErrorRef.current?.('Could not parse that .glb / .gltf file. Reverted to 3D Yeti.');
            clearActiveCharacter();
            yetiRig = createYetiMascot(maxAnisotropy, !isSoftwareGl);
            characterAnchor.add(yetiRig.root);
          }
        }
        return;
      }

      if (source.type === 'image') {
        setLoadingAsset(true);
        try {
          const loaded = await createImageCharacterCard(source.url, source.depthMapUrl);
          if (reqId !== swapRequestId) {
            loaded.dispose();
            return;
          }
          clearActiveCharacter();
          customChar = loaded;
          characterAnchor.add(customChar.root);
          setLoadingAsset(false);
        } catch {
          if (reqId === swapRequestId) {
            setLoadingAsset(false);
            onLoadErrorRef.current?.('Could not load that image file. Reverted to 3D Yeti.');
            clearActiveCharacter();
            yetiRig = createYetiMascot(maxAnisotropy, !isSoftwareGl);
            characterAnchor.add(yetiRig.root);
          }
        }
      }
    };

    swapCharacterRef.current = (src) => {
      void mountCharacterSource(src);
    };

    // Mount initial character source immediately
    void mountCharacterSource(characterSource);

    // Pre-warm shaders once on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // POINTER TRACKING, TOUCH AMBIENT SWAY, & REDUCED MOTION
    // =========================================================================
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointerQuery = window.matchMedia('(hover: none), (pointer: coarse)');
    let reducedMotion = reducedMotionQuery.matches;
    let isTouchOnly = coarsePointerQuery.matches;

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    const onCoarseChange = (e: MediaQueryListEvent) => {
      isTouchOnly = e.matches;
    };
    reducedMotionQuery.addEventListener('change', onReducedMotionChange);
    coarsePointerQuery.addEventListener('change', onCoarseChange);

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rawClientX = width * 0.5;
    let rawClientY = height * 0.5;
    let pointerActive = false;
    let touchOverrideTimer = 0;

    const updateNormalizedPointer = (clientX: number, clientY: number) => {
      const rect = mountEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      rawClientX = clientX;
      rawClientY = clientY;
      targetX = THREE.MathUtils.clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      targetY = THREE.MathUtils.clamp(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      pointerActive = true;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touchOverrideTimer = 2.0;
      }
      updateNormalizedPointer(e.clientX, e.clientY);
    };

    const handlePointerLeave = () => {
      // Smoothly lerp character back to neutral center pose (0, 0) when leaving viewport
      targetX = 0;
      targetY = 0;
      pointerActive = false;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerLeave);

    const handleResize = () => {
      const w = mountEl.clientWidth || window.innerWidth;
      const h = mountEl.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      // Slightly pull back on narrow portrait viewports so mascot & headline never collide
      const portraitShift = w < 768 ? 1.55 : 0;
      camera.position.z = baseCamZ + portraitShift;
      const shiftX = w < 768 ? 0 : mascotShiftX;
      characterAnchor.position.x = shiftX;
      characterAnchor.position.y = getHillHeightAt(shiftX, 0.15);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    // Pre-allocated frame data object (zero per-frame heap allocations)
    const framePayload: PointerFrameData = {
      lerpX: 0,
      lerpY: 0,
      rawClientX: width * 0.5,
      rawClientY: height * 0.5,
      hoveringCharacter: false,
      pointerActive: false,
    };

    // =========================================================================
    // RENDER LOOP WITH VISIBILITY + VIEWPORT AUTO-PAUSE & SOFTWARE-WEBGL PACING
    // =========================================================================
    let disposed = false;
    let isInViewport = true;
    let isTabVisible = !document.hidden;
    let isLoopScheduled = false;
    let frameId = 0;
    let timeoutId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let camSectionOffsetX = 0;

    function shouldRender(): boolean {
      return !disposed && isInViewport && isTabVisible;
    }

    function scheduleNextFrame() {
      if (isLoopScheduled || !shouldRender()) return;
      isLoopScheduled = true;
      lastTime = performance.now();
      frameId = requestAnimationFrame(tick);
    }

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries[0]?.isIntersecting ?? true;
              isInViewport = visible;
              if (visible) scheduleNextFrame();
            },
            { threshold: 0.02 },
          )
        : null;
    observer?.observe(mountEl);

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
      if (isTabVisible) scheduleNextFrame();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    }

    function tick() {
      isLoopScheduled = false;
      if (!shouldRender()) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (touchOverrideTimer > 0) {
        touchOverrideTimer = Math.max(0, touchOverrideTimer - dt);
      }

      // Compute target pointer: automatic gentle figure-8 Lissajous sway on touch-only mobile devices
      let effectiveTargetX = targetX;
      let effectiveTargetY = targetY;

      if (reducedMotion) {
        effectiveTargetX = 0;
        effectiveTargetY = 0;
      } else if (isTouchOnly && touchOverrideTimer <= 0) {
        effectiveTargetX = Math.sin(elapsed * 0.55) * 0.62;
        effectiveTargetY = Math.sin(elapsed * 1.1) * 0.36;
      }

      // Frame-rate independent linear interpolation (0.06 inertia per 60fps frame)
      const alpha = reducedMotion ? 1 : 1 - Math.exp(-POINTER_LERP_RATE * dt);
      currentX += (effectiveTargetX - currentX) * alpha;
      currentY += (effectiveTargetY - currentY) * alpha;

      // Subtle camera framing shift when user opens a section drawer on the right
      const desiredSectionOffset = activeSectionRef.current === 'device' ? 0 : -0.35;
      camSectionOffsetX += (desiredSectionOffset - camSectionOffsetX) * (1 - Math.exp(-4.5 * dt));

      const camParallaxX = reducedMotion ? 0 : currentX * 0.16;
      const camParallaxY = reducedMotion ? 0 : -currentY * 0.08;
      camera.position.x = baseCamX + camParallaxX + camSectionOffsetX;
      camera.position.y = baseCamY + camParallaxY;
      camera.lookAt(0.05 + camSectionOffsetX * 0.4, 1.5, 0);

      // Update environment layers (0.3x reverse sky/clouds, 1.2x foreground grassy hill)
      environment.update(elapsed, dt, currentX, currentY, reducedMotion);

      // Update active midground character (1.0x cursor tracking + idle animation)
      if (yetiRig) {
        updateYetiRig(yetiRig, elapsed, dt, currentX, currentY, reducedMotion);
      } else if (customChar) {
        customChar.update(elapsed, dt, currentX, currentY, reducedMotion);
      }

      // Keep contact shadow tracking subtle character shift
      contactShadow.position.x = reducedMotion ? 0 : currentX * 0.22;

      // Check approximate screen-space hover zone over center character for custom cursor glow
      const charCenterNormX = window.innerWidth < 768 ? 0 : 0.08;
      const hoveringCharacter =
        pointerActive &&
        Math.abs(targetX - charCenterNormX) < 0.28 &&
        targetY > -0.45 &&
        targetY < 0.62;

      if (onPointerFrameRef.current) {
        framePayload.lerpX = currentX;
        framePayload.lerpY = currentY;
        framePayload.rawClientX = rawClientX;
        framePayload.rawClientY = rawClientY;
        framePayload.hoveringCharacter = hoveringCharacter;
        framePayload.pointerActive = pointerActive;
        onPointerFrameRef.current(framePayload);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => {
          scheduleNextFrame();
        });
      } else {
        scheduleNextFrame();
      }
    }

    scheduleNextFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timeoutId);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      swapCharacterRef.current = null;
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
      coarsePointerQuery.removeEventListener('change', onCoarseChange);
      domEl.removeEventListener('webglcontextlost', handleContextLost);
      domEl.removeEventListener('webglcontextrestored', handleContextRestored);

      clearActiveCharacter();
      environment.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      contactShadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
    // Mount WebGL renderer once; characterSource updates use swapCharacterRef cleanly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characterSource.type === 'spline']);

  // Track serialized source identity so equivalent props never tear down and rebuild the 3D mascot
  const lastSourceKeyRef = useRef<string>(
    `${characterSource.type}:${'url' in characterSource ? characterSource.url : ''}`,
  );

  // Trigger hot-swap only when characterSource meaningfully changes (without recreating WebGL context)
  useEffect(() => {
    if (characterSource.type === 'spline') return;
    const nextKey = `${characterSource.type}:${'url' in characterSource ? characterSource.url : ''}`;
    if (nextKey === lastSourceKeyRef.current) return;
    lastSourceKeyRef.current = nextKey;
    swapCharacterRef.current?.(characterSource);
  }, [characterSource]);

  // Optional Spline 3D Scene Swap-In Mode
  if (characterSource.type === 'spline') {
    return (
      <div className="absolute inset-0 w-full h-full bg-gradient-to-b from-sky-500 via-sky-300 to-emerald-600">
        <iframe
          src={characterSource.url}
          title={characterSource.label || 'Spline 3D Hero Scene'}
          className="w-full h-full border-0"
          allow="fullscreen; xr-spatial-tracking"
        />
      </div>
    );
  }

  // Graceful fallback if WebGL is unavailable in the browser
  if (webglUnavailable) {
    return (
      <div
        className="absolute inset-0 w-full h-full flex items-center justify-center"
        style={{
          background:
            'linear-gradient(180deg, #277ce6 0%, #75c4fa 52%, #dff4ff 68%, #4ea93f 72%, #2c7829 100%)',
        }}
      >
        <div className="bg-zinc-900/80 text-white px-6 py-4 rounded-2xl text-sm max-w-sm text-center">
          Interactive 3D WebGL viewport is unavailable in this browser environment.
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden">
      {/* Isolated WebGL canvas mount point */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Subtle loading indicator only while parsing an uploaded .glb or .png */}
      {loadingAsset && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
          <div className="bg-zinc-900/85 text-white text-xs font-medium px-4 py-2 rounded-full">
            Loading custom asset...
          </div>
        </div>
      )}
    </div>
  );
}
