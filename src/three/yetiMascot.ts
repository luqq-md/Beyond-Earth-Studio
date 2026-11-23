import * as THREE from 'three';
import { createFurTextures, FurTextureSet } from './proceduralTextures';

export interface YetiRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  leftEyePivot: THREE.Group;
  rightEyePivot: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  rightArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  compassCharm: THREE.Group;
  blinkTimer: number;
  nextBlinkAt: number;
  blinkProgress: number;
  dispose: () => void;
}

const DEG_TO_RAD = Math.PI / 180;
const MAX_HEAD_YAW = 15 * DEG_TO_RAD; // ±15° Y-axis
const MAX_HEAD_PITCH = 10 * DEG_TO_RAD; // ±10° X-axis

/**
 * Builds a stylized, friendly composite 3D Fluffy Yeti Mascot using procedural
 * LatheGeometry, TubeGeometry, and layered tactile fur tufts.
 *
 * Hierarchy:
 *   root (pivoted at bottom-center y=0 so feet sit flush on the grassy hill)
 *    ├── feet + lower hips
 *    └── bodyPivot (breathing & gentle torso follow)
 *         └── upperBody (plush chest, belly patch, fur tufts, explorer collar)
 *              ├── headGroup (independent cursor tracking up to ±15° Y, ±10° X)
 *              │    ├── cranium + layered fur tufts + ears
 *              │    ├── warm face mask + rosy blush + nose + smile
 *              │    ├── leftEyePivot & rightEyePivot (gaze tracking + blinking eyelids)
 *              │    └── curved ivory horns (TubeGeometry)
 *              ├── rightArmPivot -> rightForearmPivot (friendly waving motion)
 *              └── leftArmPivot (relaxed counterweight sway)
 */
export function createYetiMascot(maxAnisotropy: number, castShadow: boolean): YetiRig {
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

  const furTextures: FurTextureSet = createFurTextures(maxAnisotropy);

  // Tactile matte plush yeti fur (high roughness ~0.92 for wool/fleece feel)
  const mainFurMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      map: furTextures.albedoMap,
      bumpMap: furTextures.bumpMap,
      bumpScale: 0.045,
      roughnessMap: furTextures.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  // Softer cool-tinted fur for layered tufts & ruff accents
  const tuftFurMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6f0fc,
      map: furTextures.albedoMap,
      bumpMap: furTextures.bumpMap,
      bumpScale: 0.055,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  // Warm cream belly patch
  const bellyFurMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      bumpMap: furTextures.bumpMap,
      bumpScale: 0.03,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  // Soft warm-peach skin for face, ears inner, and paw pads
  const faceSkinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7d8c4,
      roughness: 0.66,
      metalness: 0.0,
    }),
  );

  // Rosy cheek blush & paw pad accent
  const blushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf49a96,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );

  // Soft dark plum/espresso nose & mouth
  const featureDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c2432,
      roughness: 0.42,
      metalness: 0.05,
    }),
  );

  // Glossy expressive eyes with crisp clearcoat catchlights
  const eyeGlossMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x14121b,
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );

  // Crisp bright catchlight sparkle spheres inside eyes
  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    }),
  );

  // Satin warm-ivory curved horns (roughness delta >= 0.6 vs matte fur!)
  const hornMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1dfc3,
      roughness: 0.3,
      metalness: 0.06,
    }),
  );

  // Explorer scarf/collar in deep charcoal-sage with neon-lime accent trim
  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2b27,
      roughness: 0.76,
      metalness: 0.08,
    }),
  );

  const limeTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7cff3b,
      emissive: 0x2a6610,
      emissiveIntensity: 0.35,
      roughness: 0.38,
      metalness: 0.1,
    }),
  );

  // Brushed gold/brass charm on collar (reflects RoomEnvironment!)
  const brassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6be63,
      roughness: 0.22,
      metalness: 0.9,
      clearcoat: 0.4,
    }),
  );

  const root = new THREE.Group();
  root.name = 'YetiMascotRoot';
  root.scale.setScalar(0.88);

  const setupShadow = (mesh: THREE.Mesh) => {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  };

  // =========================================================================
  // 1. FEET & LOWER STANCE (grounded at y = 0)
  // =========================================================================
  const footGeo = trackGeo(new THREE.SphereGeometry(0.32, 24, 18));
  const soleGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.26, 0.06, 20));
  const toeGeo = trackGeo(new THREE.SphereGeometry(0.095, 14, 12));

  [-1, 1].forEach((side) => {
    const footGroup = new THREE.Group();
    footGroup.position.set(side * 0.44, 0.21, 0.08);
    footGroup.rotation.y = side * -0.18;

    const footMesh = setupShadow(new THREE.Mesh(footGeo, mainFurMat));
    footMesh.scale.set(0.95, 0.68, 1.25);
    footGroup.add(footMesh);

    const soleMesh = setupShadow(new THREE.Mesh(soleGeo, faceSkinMat));
    soleMesh.position.set(0, -0.18, 0.02);
    footGroup.add(soleMesh);

    // Three rounded plush toes per foot
    [-0.14, 0, 0.14].forEach((tx, idx) => {
      const toe = setupShadow(new THREE.Mesh(toeGeo, tuftFurMat));
      toe.position.set(tx, -0.05, 0.36 + (idx === 1 ? 0.035 : 0));
      toe.scale.set(0.9, 0.85, 1.05);
      footGroup.add(toe);
    });

    root.add(footGroup);
  });

  // =========================================================================
  // 2. PLUSH TORSO (LatheGeometry silhouette + sculpted fur tufts)
  // =========================================================================
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.22, 0);
  root.add(bodyPivot);

  const upperBody = new THREE.Group();
  bodyPivot.add(upperBody);

  // Pear-shaped friendly yeti torso via LatheGeometry
  const torsoProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.56, 0.06),
    new THREE.Vector2(0.84, 0.34),
    new THREE.Vector2(0.92, 0.68),
    new THREE.Vector2(0.86, 1.06),
    new THREE.Vector2(0.72, 1.38),
    new THREE.Vector2(0.54, 1.56),
    new THREE.Vector2(0.01, 1.62),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 36));
  const torsoMesh = setupShadow(new THREE.Mesh(torsoGeo, mainFurMat));
  torsoMesh.scale.set(1.06, 1.0, 0.94);
  upperBody.add(torsoMesh);

  // Soft cream belly patch nestled on front
  const bellyGeo = trackGeo(new THREE.SphereGeometry(0.62, 28, 22));
  const bellyMesh = setupShadow(new THREE.Mesh(bellyGeo, bellyFurMat));
  bellyMesh.position.set(0, 0.72, 0.42);
  bellyMesh.scale.set(0.98, 1.08, 0.68);
  upperBody.add(bellyMesh);

  // Sculpted fluffy fur tufts around hips, chest, and shoulders for unmistakable fluffy silhouette
  const tuftGeo = trackGeo(new THREE.SphereGeometry(0.24, 16, 14));
  const torsoTuftPlacements: Array<[number, number, number, number, number, number]> = [
    // Shoulder puffs
    [-0.78, 1.24, 0.06, 1.15, 0.95, 1.0],
    [0.78, 1.24, 0.06, 1.15, 0.95, 1.0],
    [-0.62, 1.38, 0.16, 0.95, 0.85, 0.95],
    [0.62, 1.38, 0.16, 0.95, 0.85, 0.95],
    // Chest ruff
    [0, 1.26, 0.68, 1.2, 0.8, 0.78],
    [-0.36, 1.22, 0.62, 1.0, 0.82, 0.8],
    [0.36, 1.22, 0.62, 1.0, 0.82, 0.8],
    // Lower hip fluff ring
    [-0.82, 0.44, 0.25, 1.1, 0.9, 1.0],
    [0.82, 0.44, 0.25, 1.1, 0.9, 1.0],
    [-0.58, 0.34, 0.6, 0.95, 0.85, 0.85],
    [0.58, 0.34, 0.6, 0.95, 0.85, 0.85],
    [0, 0.3, 0.72, 1.05, 0.8, 0.75],
    // Back fluff
    [-0.55, 0.95, -0.68, 1.15, 1.0, 0.9],
    [0.55, 0.95, -0.68, 1.15, 1.0, 0.9],
    [0, 0.62, -0.78, 1.25, 1.0, 0.95],
  ];

  torsoTuftPlacements.forEach(([x, y, z, sx, sy, sz], i) => {
    const tuft = setupShadow(new THREE.Mesh(tuftGeo, i % 2 === 0 ? mainFurMat : tuftFurMat));
    tuft.position.set(x, y, z);
    tuft.scale.set(sx, sy, sz);
    upperBody.add(tuft);
  });

  // Stylish Explorer Collar + Neon-Lime Trim + Brass Compass Charm
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.62, 0.115, 18, 40));
  const collarMesh = setupShadow(new THREE.Mesh(collarGeo, collarMat));
  collarMesh.position.set(0, 1.48, 0.04);
  collarMesh.rotation.x = Math.PI / 2 + 0.12;
  collarMesh.scale.set(1.06, 0.96, 1.0);
  upperBody.add(collarMesh);

  const trimGeo = trackGeo(new THREE.TorusGeometry(0.635, 0.026, 12, 40));
  const trimMesh = new THREE.Mesh(trimGeo, limeTrimMat);
  trimMesh.position.set(0, 1.45, 0.05);
  trimMesh.rotation.x = Math.PI / 2 + 0.12;
  trimMesh.scale.set(1.06, 0.96, 1.0);
  upperBody.add(trimMesh);

  const compassCharm = new THREE.Group();
  compassCharm.position.set(0, 1.36, 0.72);
  const charmDisc = setupShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.045, 24)), brassMat),
  );
  charmDisc.rotation.x = Math.PI / 2;
  compassCharm.add(charmDisc);
  const charmCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.052, 20)),
    limeTrimMat,
  );
  charmCore.rotation.x = Math.PI / 2;
  compassCharm.add(charmCore);
  upperBody.add(compassCharm);

  // =========================================================================
  // 3. ARTICULATED HEAD GROUP (cursor-follow pivot)
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0.04);
  upperBody.add(headGroup);

  // Main fluffy cranium
  const craniumGeo = trackGeo(new THREE.SphereGeometry(0.76, 36, 28));
  const craniumMesh = setupShadow(new THREE.Mesh(craniumGeo, mainFurMat));
  craniumMesh.position.set(0, 0.48, 0);
  craniumMesh.scale.set(1.12, 0.98, 1.02);
  headGroup.add(craniumMesh);

  // Layered cheek & crown fur tufts framing the friendly face
  const headTuftGeo = trackGeo(new THREE.SphereGeometry(0.22, 16, 14));
  const headTufts: Array<[number, number, number, number, number, number]> = [
    // Puffy cheek tufts
    [-0.78, 0.32, 0.22, 1.05, 0.92, 0.92],
    [0.78, 0.32, 0.22, 1.05, 0.92, 0.92],
    [-0.68, 0.14, 0.34, 0.95, 0.82, 0.85],
    [0.68, 0.14, 0.34, 0.95, 0.82, 0.85],
    // Forehead & crown hair swoop
    [0, 1.24, 0.12, 1.1, 0.9, 1.0],
    [-0.24, 1.2, 0.16, 0.92, 0.84, 0.9],
    [0.26, 1.18, 0.14, 0.88, 0.82, 0.88],
    [0.06, 1.34, 0.18, 0.65, 0.72, 0.65],
    // Chin beard fluff
    [0, -0.02, 0.56, 1.05, 0.65, 0.75],
    [-0.28, 0.02, 0.52, 0.85, 0.68, 0.75],
    [0.28, 0.02, 0.52, 0.85, 0.68, 0.75],
  ];

  headTufts.forEach(([x, y, z, sx, sy, sz], i) => {
    const t = setupShadow(new THREE.Mesh(headTuftGeo, i % 3 === 0 ? tuftFurMat : mainFurMat));
    t.position.set(x, y, z);
    t.scale.set(sx, sy, sz);
    headGroup.add(t);
  });

  // Warm peach face inset plate
  const faceGeo = trackGeo(new THREE.SphereGeometry(0.56, 32, 24));
  const faceMesh = setupShadow(new THREE.Mesh(faceGeo, faceSkinMat));
  faceMesh.position.set(0, 0.44, 0.36);
  faceMesh.scale.set(1.06, 0.86, 0.72);
  headGroup.add(faceMesh);

  // Cute rounded furry ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.2, 18, 14));
  const innerEarGeo = trackGeo(new THREE.SphereGeometry(0.12, 14, 12));
  [-1, 1].forEach((side) => {
    const ear = setupShadow(new THREE.Mesh(earGeo, mainFurMat));
    ear.position.set(side * 0.84, 0.62, -0.02);
    ear.scale.set(0.82, 1.05, 0.68);
    ear.rotation.z = side * -0.32;
    headGroup.add(ear);

    const innerEar = new THREE.Mesh(innerEarGeo, faceSkinMat);
    innerEar.position.set(side * 0.83, 0.61, 0.06);
    innerEar.scale.set(0.75, 0.9, 0.45);
    innerEar.rotation.z = side * -0.32;
    headGroup.add(innerEar);
  });

  // Curved satin-ivory Yeti Horns (TubeGeometry along smooth Bezier curve)
  [-1, 1].forEach((side) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.46, 1.04, 0.04),
      new THREE.Vector3(side * 0.68, 1.24, 0.06),
      new THREE.Vector3(side * 0.76, 1.44, 0.14),
      new THREE.Vector3(side * 0.66, 1.56, 0.22),
    ]);
    const hornGeo = trackGeo(new THREE.TubeGeometry(curve, 22, 0.115, 16, false));
    // Taper radius gently along horn length
    const posAttr = hornGeo.attributes.position;
    const centerPoint = new THREE.Vector3();
    const vertex = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      const ringIndex = Math.floor(i / 17);
      const t = Math.min(1, ringIndex / 22);
      curve.getPoint(t, centerPoint);
      vertex.fromBufferAttribute(posAttr, i);
      const scale = 1.0 - t * 0.78;
      vertex.sub(centerPoint).multiplyScalar(scale).add(centerPoint);
      posAttr.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    hornGeo.computeVertexNormals();

    const hornMesh = setupShadow(new THREE.Mesh(hornGeo, hornMat));
    headGroup.add(hornMesh);

    // Smooth rounded horn tip cap
    const tipCap = setupShadow(
      new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 12, 10)), hornMat),
    );
    tipCap.position.set(side * 0.66, 1.56, 0.22);
    headGroup.add(tipCap);
  });

  // Expressive Eyes with gaze pivot, glossy cornea, catchlights & blinking eyelids
  const eyeBallGeo = trackGeo(new THREE.SphereGeometry(0.112, 22, 18));
  const mainHighlightGeo = trackGeo(new THREE.SphereGeometry(0.032, 10, 10));
  const subHighlightGeo = trackGeo(new THREE.SphereGeometry(0.015, 8, 8));
  const eyelidGeo = trackGeo(
    new THREE.SphereGeometry(0.126, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
  );

  const buildEye = (side: -1 | 1) => {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(side * 0.23, 0.54, 0.72);
    headGroup.add(eyePivot);

    const eyeMesh = new THREE.Mesh(eyeBallGeo, eyeGlossMat);
    eyeMesh.scale.set(0.95, 1.08, 0.85);
    eyePivot.add(eyeMesh);

    const hl1 = new THREE.Mesh(mainHighlightGeo, catchlightMat);
    hl1.position.set(0.038, 0.044, 0.086);
    eyePivot.add(hl1);

    const hl2 = new THREE.Mesh(subHighlightGeo, catchlightMat);
    hl2.position.set(-0.032, -0.032, 0.088);
    eyePivot.add(hl2);

    // Eyelid cap (rotates closed during blinks)
    const eyelid = new THREE.Mesh(eyelidGeo, faceSkinMat);
    eyelid.position.set(side * 0.23, 0.54, 0.72);
    eyelid.scale.set(1.04, 1.12, 0.94);
    eyelid.rotation.x = -Math.PI * 0.62; // Open resting pose
    headGroup.add(eyelid);

    return { eyePivot, eyelid };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  // Soft expressive eyebrows
  const browGeo = trackGeo(new THREE.CapsuleGeometry(0.032, 0.12, 8, 12));
  [-1, 1].forEach((side) => {
    const brow = new THREE.Mesh(browGeo, tuftFurMat);
    brow.position.set(side * 0.24, 0.72, 0.73);
    brow.rotation.z = Math.PI / 2 + side * -0.14;
    brow.rotation.y = side * 0.18;
    headGroup.add(brow);
  });

  // Friendly button nose
  const noseMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.068, 18, 14)),
    featureDarkMat,
  );
  noseMesh.position.set(0, 0.42, 0.81);
  noseMesh.scale.set(1.28, 0.84, 0.82);
  headGroup.add(noseMesh);

  // Warm happy smile curve
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.15, 0.3, 0.77),
    new THREE.Vector3(-0.06, 0.24, 0.805),
    new THREE.Vector3(0.06, 0.24, 0.805),
    new THREE.Vector3(0.15, 0.3, 0.77),
  ]);
  const smileMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(smileCurve, 18, 0.022, 10, false)),
    featureDarkMat,
  );
  headGroup.add(smileMesh);

  // Soft rosy cheek blush ovals
  const blushGeo = trackGeo(new THREE.SphereGeometry(0.095, 16, 12));
  [-1, 1].forEach((side) => {
    const blush = new THREE.Mesh(blushGeo, blushMat);
    blush.position.set(side * 0.36, 0.38, 0.67);
    blush.scale.set(1.25, 0.72, 0.35);
    blush.rotation.y = side * 0.38;
    headGroup.add(blush);
  });

  // =========================================================================
  // 4. ARTICULATED ARMS (Right arm waves gently; Left arm balances naturally)
  // =========================================================================
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.21, 0.38, 14, 18));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.19, 0.34, 14, 18));
  const pawGeo = trackGeo(new THREE.SphereGeometry(0.22, 20, 16));
  const thumbGeo = trackGeo(new THREE.SphereGeometry(0.088, 14, 12));
  const padGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 12));

  // Right arm (viewer's right -> friendly waving arm)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.84, 1.18, 0.06);
  rightArmPivot.rotation.set(0.18, 0.1, 0.92); // Raised greeting posture
  upperBody.add(rightArmPivot);

  const rightUpperMesh = setupShadow(new THREE.Mesh(upperArmGeo, mainFurMat));
  rightUpperMesh.position.set(0, -0.24, 0);
  rightArmPivot.add(rightUpperMesh);

  const rightForearmPivot = new THREE.Group();
  rightForearmPivot.position.set(0, -0.46, 0.02);
  rightForearmPivot.rotation.set(-0.32, 0, 1.25); // Elbow bent upward for friendly wave
  rightArmPivot.add(rightForearmPivot);

  const rightForearmMesh = setupShadow(new THREE.Mesh(forearmGeo, mainFurMat));
  rightForearmMesh.position.set(0, -0.2, 0);
  rightForearmPivot.add(rightForearmMesh);

  // Fluffy wrist cuff
  const cuffGeo = trackGeo(new THREE.TorusGeometry(0.2, 0.075, 12, 22));
  const rightCuff = setupShadow(new THREE.Mesh(cuffGeo, tuftFurMat));
  rightCuff.position.set(0, -0.38, 0);
  rightCuff.rotation.x = Math.PI / 2;
  rightForearmPivot.add(rightCuff);

  // Friendly waving paw with warm palm pad
  const rightPaw = setupShadow(new THREE.Mesh(pawGeo, mainFurMat));
  rightPaw.position.set(0, -0.5, 0.02);
  rightPaw.scale.set(1.06, 0.95, 0.72);
  rightForearmPivot.add(rightPaw);

  const rightPad = new THREE.Mesh(padGeo, faceSkinMat);
  rightPad.position.set(0, -0.5, 0.14);
  rightPad.scale.set(1.05, 0.95, 0.4);
  rightForearmPivot.add(rightPad);

  const rightThumb = setupShadow(new THREE.Mesh(thumbGeo, tuftFurMat));
  rightThumb.position.set(-0.2, -0.46, 0.05);
  rightForearmPivot.add(rightThumb);

  // Left arm (viewer's left -> relaxed resting sway)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.84, 1.18, 0.06);
  leftArmPivot.rotation.set(0.08, 0.0, -0.28);
  upperBody.add(leftArmPivot);

  const leftUpperMesh = setupShadow(new THREE.Mesh(upperArmGeo, mainFurMat));
  leftUpperMesh.position.set(0, -0.26, 0);
  leftArmPivot.add(leftUpperMesh);

  const leftForearmMesh = setupShadow(new THREE.Mesh(forearmGeo, mainFurMat));
  leftForearmMesh.position.set(-0.08, -0.62, 0.12);
  leftForearmMesh.rotation.set(-0.34, 0, -0.14);
  leftArmPivot.add(leftForearmMesh);

  const leftPaw = setupShadow(new THREE.Mesh(pawGeo, mainFurMat));
  leftPaw.position.set(-0.14, -0.88, 0.24);
  leftPaw.scale.set(0.95, 0.95, 0.85);
  leftArmPivot.add(leftPaw);

  return {
    root,
    bodyPivot,
    upperBody,
    headGroup,
    leftEyePivot: leftEye.eyePivot,
    rightEyePivot: rightEye.eyePivot,
    leftEyelid: leftEye.eyelid,
    rightEyelid: rightEye.eyelid,
    rightArmPivot,
    rightForearmPivot,
    leftArmPivot,
    compassCharm,
    blinkTimer: 0,
    nextBlinkAt: 2.6,
    blinkProgress: 0,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      furTextures.dispose();
    },
  };
}

/**
 * Updates the procedural 3D Yeti rig per frame with zero allocations:
 * - Cursor-follow head & upper body rotation (max ±15° Y, ±10° X)
 * - Subtle horizontal/vertical position shift (±25px screen equivalent)
 * - Idle breathing scale, friendly waving hand motion, and occasional blink
 */
export function updateYetiRig(
  rig: YetiRig,
  elapsed: number,
  dt: number,
  lerpX: number,
  lerpY: number,
  reducedMotion: boolean,
): void {
  if (reducedMotion) {
    rig.root.position.x = 0;
    rig.root.position.y = 0;
    rig.upperBody.rotation.set(0, 0, 0);
    rig.upperBody.scale.set(1, 1, 1);
    rig.headGroup.rotation.set(0, 0, 0);
    rig.leftEyelid.rotation.x = -Math.PI * 0.62;
    rig.rightEyelid.rotation.x = -Math.PI * 0.62;
    return;
  }

  // 1. Midground character position shift (~±25px screen equivalent in world units)
  rig.root.position.x = lerpX * 0.22;
  rig.root.position.y = -lerpY * 0.1;

  // 2. Smooth upper body follow (shares ~35% of rotation for organic weight)
  const breath = Math.sin(elapsed * 2.05);
  rig.upperBody.scale.set(
    1 + breath * 0.018,
    1 + breath * 0.024,
    1 + breath * 0.015,
  );
  rig.upperBody.rotation.y = lerpX * (MAX_HEAD_YAW * 0.42);
  rig.upperBody.rotation.x = lerpY * (MAX_HEAD_PITCH * 0.38);
  rig.upperBody.rotation.z = -lerpX * 0.045 + Math.sin(elapsed * 1.15) * 0.014;

  // 3. Articulated head tracking (reaches combined ±15° Y-axis, ±10° X-axis)
  rig.headGroup.rotation.y = lerpX * (MAX_HEAD_YAW * 0.64);
  rig.headGroup.rotation.x = lerpY * (MAX_HEAD_PITCH * 0.66) + Math.sin(elapsed * 1.6) * 0.018;
  rig.headGroup.rotation.z = -lerpX * 0.055;

  // Subtle eye-gaze micro-follow
  const eyeYaw = lerpX * 0.2;
  const eyePitch = lerpY * 0.14;
  rig.leftEyePivot.rotation.set(eyePitch, eyeYaw, 0);
  rig.rightEyePivot.rotation.set(eyePitch, eyeYaw, 0);

  // 4. Friendly waving right hand & counterweight left arm
  const waveCycle = Math.sin(elapsed * 3.1);
  const secondaryWave = Math.sin(elapsed * 1.55);
  rig.rightArmPivot.rotation.z = 1.12 + secondaryWave * 0.08 + lerpX * 0.06;
  rig.rightArmPivot.rotation.x = 0.16 + lerpY * 0.08;
  rig.rightForearmPivot.rotation.z = 1.4 + waveCycle * 0.28;
  rig.rightForearmPivot.rotation.y = Math.cos(elapsed * 3.1) * 0.09;

  rig.leftArmPivot.rotation.z = -0.28 + Math.sin(elapsed * 1.8 + 1.0) * 0.045 - lerpX * 0.04;
  rig.leftArmPivot.rotation.x = 0.08 + breath * 0.03;

  // Gentle sway on brass collar charm
  rig.compassCharm.rotation.z = -lerpX * 0.18 + Math.sin(elapsed * 2.2) * 0.04;

  // 5. Occasional natural blink every 3.0 - 5.2 seconds
  rig.blinkTimer += dt;
  if (rig.blinkTimer >= rig.nextBlinkAt) {
    rig.blinkProgress += dt * 7.8; // Crisp ~0.25s full blink cycle
    if (rig.blinkProgress >= Math.PI) {
      rig.blinkProgress = 0;
      rig.blinkTimer = 0;
      // Deterministic-feeling organic interval between 2.8s and 5.2s
      rig.nextBlinkAt = 2.8 + ((Math.sin(elapsed * 17.3) + 1) * 0.5) * 2.4;
    }
  }
  const blinkAmount = rig.blinkProgress > 0 ? Math.sin(rig.blinkProgress) : 0;
  // Open = -0.62 * PI, Closed = +0.18 * PI
  const eyelidAngle = THREE.MathUtils.lerp(-Math.PI * 0.62, Math.PI * 0.16, blinkAmount);
  rig.leftEyelid.rotation.x = eyelidAngle;
  rig.rightEyelid.rotation.x = eyelidAngle;
}
