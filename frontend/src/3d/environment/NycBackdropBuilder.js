import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { disposeObject3D, freezeStaticTransforms } from '../utils/dispose.js';

function normalizeStatic(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Lightweight 3-stop vertical gradient Sky Dome shader with delicate evening stars.
 * Switches smoothly between warm New York afternoon and indigo Greenwich Village twilight
 * via uniforms only (0 shader recompiles, 1 draw call, unaffected by scene fog).
 */
function createNycSkyDome() {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#6ca6d4') },
    uMidColor: { value: new THREE.Color('#c8dce8') },
    uHorizonColor: { value: new THREE.Color('#f5d8bc') },
    uGroundColor: { value: new THREE.Color('#9c7f6c') },
    uStarIntensity: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform float uStarIntensity;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        float h = clamp(vWorldDir.y, -1.0, 1.0);
        vec3 col;
        if (h >= 0.0) {
          float midBlend = smoothstep(0.0, 0.28, h);
          float topBlend = smoothstep(0.24, 0.82, h);
          col = mix(uHorizonColor, uMidColor, midBlend);
          col = mix(col, uTopColor, topBlend);
        } else {
          col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.32, h));
        }

        // Crisp subtle stars in upper evening dome
        if (uStarIntensity > 0.01 && h > 0.14) {
          vec2 skyUv = vWorldDir.xz / (h + 0.35) * 24.0;
          vec2 cell = floor(skyUv);
          vec2 f = fract(skyUv) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.965) {
            float d = length(f);
            float star = smoothstep(0.18, 0.02, d) * smoothstep(0.14, 0.38, h);
            col += vec3(1.0, 0.96, 0.84) * star * uStarIntensity * (0.55 + 0.45 * fract(rnd * 37.0));
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(62, 24, 16), mat);
  dome.name = 'nyc_sky_dome';
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return { dome, uniforms };
}

/**
 * Builds the Stylized Low-Poly Greenwich Village / New York City exterior backdrop
 * surrounding the Boongood × Friends 3D Office so there is NEVER an empty floating void.
 *
 * Performance Architecture (threejs-performance):
 * - Static brownstones, red-brick rowhouses, cornices, water tower, sidewalk, street,
 *   tree trunks, foliage canopies, and lamp posts are merged by material (~8 draw calls total!).
 * - All 140+ apartment windows share ONE single InstancedMesh (1 draw call) with per-instance colors.
 * - All glowing streetlamp globes share ONE single InstancedMesh (1 draw call).
 * - Zero exterior shadow casters (`castShadow = false`) so shadow-map pass pays 0 extra cost!
 * - Front camera corridor (`Z > +7.5`) stays low/open so OrbitControls & overview never clip.
 */
export function buildNycBackdrop() {
  const group = new THREE.Group();
  group.name = 'nyc_greenwich_backdrop';

  // 1. Gradient Sky Dome
  const sky = createNycSkyDome();
  group.add(sky.dome);

  // Material buckets for static geometry merging
  const buckets = {
    brownstone: [],
    redBrick: [],
    sandstone: [],
    darkTrim: [],
    sidewalk: [],
    street: [],
    awningGreen: [],
    awningCream: [],
    trunk: [],
    foliage: [],
  };

  const pushBox = (bucket, w, h, d, x, y, z, rotY = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rotY) g.rotateY(rotY);
    g.translate(x, y, z);
    bucket.push(normalizeStatic(g));
    g.dispose();
  };

  const pushCyl = (bucket, rt, rb, h, segs, x, y, z) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    g.translate(x, y, z);
    bucket.push(normalizeStatic(g));
    g.dispose();
  };

  const pushIco = (bucket, r, detail, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const g = new THREE.IcosahedronGeometry(r, detail);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    bucket.push(normalizeStatic(g));
    g.dispose();
  };

  // 2. Grounding Sidewalk Block & Cobblestone Street Plinth (right beneath office baseSlab at Y=-0.37)
  pushBox(buckets.street, 118, 0.3, 118, 0, -0.58, -8);
  // Raised Greenwich Village stone sidewalk apron surrounding the office building
  pushBox(buckets.sidewalk, 23.6, 0.16, 18.8, 0, -0.39, -0.6);
  // Across-the-street back sidewalk strip (visible outside Monica's window)
  pushBox(buckets.sidewalk, 56, 0.16, 16, 0, -0.39, -18.2);
  // Left & Right neighborhood sidewalk blocks
  pushBox(buckets.sidewalk, 18, 0.16, 38, -22.5, -0.39, -8);
  pushBox(buckets.sidewalk, 18, 0.16, 38, 22.5, -0.39, -8);

  // Subtle cream crosswalk stripes on the avenue behind & flanking the office
  for (let i = -3; i <= 3; i += 1) {
    pushBox(buckets.awningCream, 0.45, 0.02, 2.2, i * 1.15, -0.42, -9.5);
  }

  // Collect window placements for ONE single InstancedMesh
  const windowInstances = []; // { pos: [x,y,z], rotY, sx, sy, seed }

  /**
   * Adds a Greenwich Village brownstone / brick rowhouse + cornice + roof + instanced windows.
   */
  function addBuilding({
    x,
    z,
    w,
    h,
    d,
    wallBucket,
    facing = 'front', // 'front' (+Z), 'right' (+X), 'left' (-X)
    hasWaterTower = false,
    hasAwning = false,
    seedBase = 1,
  }) {
    const baseY = -0.31;
    // Main facade shell
    pushBox(wallBucket, w, h, d, x, baseY + h * 0.5, z);
    // Warm limestone ground plinth + cornice ledge
    pushBox(buckets.sandstone, w + 0.16, 0.55, d + 0.16, x, baseY + 0.28, z);
    pushBox(buckets.sandstone, w + 0.32, 0.28, d + 0.32, x, baseY + h + 0.1, z);
    // Dark slate rooftop cap & parapet
    pushBox(buckets.darkTrim, w + 0.12, 0.22, d + 0.12, x, baseY + h + 0.3, z);

    // Classic NYC wooden rooftop water tower silhouette!
    if (hasWaterTower) {
      const wtX = x + w * 0.2;
      const wtZ = z - d * 0.12;
      const wtBase = baseY + h + 0.4;
      for (const [lx, lz] of [
        [-0.45, -0.45],
        [0.45, -0.45],
        [-0.45, 0.45],
        [0.45, 0.45],
      ]) {
        pushCyl(buckets.darkTrim, 0.06, 0.08, 1.45, 6, wtX + lx, wtBase + 0.72, wtZ + lz);
      }
      pushCyl(buckets.brownstone, 0.82, 0.86, 1.55, 10, wtX, wtBase + 2.05, wtZ);
      const roofCone = new THREE.ConeGeometry(0.96, 0.75, 10);
      roofCone.translate(wtX, wtBase + 3.18, wtZ);
      buckets.darkTrim.push(normalizeStatic(roofCone));
      roofCone.dispose();
    }

    // Striped Central Perk café awning along the ground-floor frontage
    if (hasAwning) {
      const stripes = 6;
      const stripeW = (w * 0.78) / stripes;
      const startOffset = -((stripes - 1) * stripeW) * 0.5;
      for (let i = 0; i < stripes; i += 1) {
        const b = i % 2 === 0 ? buckets.awningGreen : buckets.awningCream;
        const off = startOffset + i * stripeW;
        if (facing === 'front') {
          pushBox(b, stripeW - 0.02, 0.14, 1.15, x + off, baseY + 2.35, z + d * 0.5 + 0.55);
        } else if (facing === 'left') {
          pushBox(b, 1.15, 0.14, stripeW - 0.02, x - w * 0.5 - 0.55, baseY + 2.35, z + off);
        } else if (facing === 'right') {
          pushBox(b, 1.15, 0.14, stripeW - 0.02, x + w * 0.5 + 0.55, baseY + 2.35, z + off);
        }
      }
    }

    // Populate instanced apartment windows along the visible face
    const floors = Math.max(2, Math.floor((h - 1.4) / 2.05));
    const span = facing === 'front' ? w : d;
    const cols = Math.max(2, Math.floor((span - 1.2) / 1.55));
    const colSpacing = (span - 1.5) / Math.max(1, cols - 1);

    for (let f = 0; f < floors; f += 1) {
      const wy = baseY + 2.1 + f * 2.0;
      if (wy > baseY + h - 0.85) break;
      for (let c = 0; c < cols; c += 1) {
        const localAlong = cols === 1 ? 0 : -((span - 1.5) * 0.5) + c * colSpacing;
        let wx = x;
        let wz = z;
        let rotY = 0;
        if (facing === 'front') {
          wx = x + localAlong;
          wz = z + d * 0.5 + 0.03;
          rotY = 0;
          // Thin sandstone sill under window
          pushBox(buckets.sandstone, 0.96, 0.09, 0.14, wx, wy - 0.56, wz + 0.03);
        } else if (facing === 'right') {
          wx = x + w * 0.5 + 0.03;
          wz = z + localAlong;
          rotY = Math.PI / 2;
          pushBox(buckets.sandstone, 0.14, 0.09, 0.96, wx + 0.03, wy - 0.56, wz);
        } else {
          wx = x - w * 0.5 - 0.03;
          wz = z + localAlong;
          rotY = -Math.PI / 2;
          pushBox(buckets.sandstone, 0.14, 0.09, 0.96, wx - 0.03, wy - 0.56, wz);
        }

        windowInstances.push({
          pos: [wx, wy, wz],
          rotY,
          sx: 0.82,
          sy: 1.08,
          seed: seedBase * 31 + f * 13 + c * 7,
        });
      }
    }
  }

  // 3. Back Greenwich Village Street Row (seen directly through Monica's window & above back walls!)
  const backBuildings = [
    { x: -16.5, z: -15.8, w: 6.4, h: 10.6, d: 5.2, wallBucket: buckets.brownstone, facing: 'front', seedBase: 1 },
    { x: -9.6, z: -15.2, w: 6.6, h: 11.8, d: 5.4, wallBucket: buckets.redBrick, facing: 'front', hasWaterTower: true, seedBase: 2 },
    { x: -2.4, z: -15.0, w: 6.8, h: 9.8, d: 5.0, wallBucket: buckets.brownstone, facing: 'front', hasAwning: true, seedBase: 3 },
    { x: 4.8, z: -15.6, w: 6.6, h: 12.2, d: 5.4, wallBucket: buckets.redBrick, facing: 'front', seedBase: 4 },
    { x: 11.8, z: -15.2, w: 6.4, h: 10.4, d: 5.2, wallBucket: buckets.sandstone, facing: 'front', hasAwning: true, seedBase: 5 },
    { x: 18.4, z: -16.0, w: 6.2, h: 9.6, d: 5.0, wallBucket: buckets.brownstone, facing: 'front', seedBase: 6 },
    // Farther skyline silhouettes behind the street row for gentle urban depth
    { x: -6.0, z: -24.5, w: 9.0, h: 16.5, d: 6.5, wallBucket: buckets.brownstone, facing: 'front', seedBase: 7 },
    { x: 6.5, z: -25.0, w: 9.5, h: 17.5, d: 6.5, wallBucket: buckets.redBrick, facing: 'front', hasWaterTower: true, seedBase: 8 },
  ];
  for (const cfg of backBuildings) addBuilding(cfg);

  // 4. Left & Right Flanking Rowhouses (frame wide 956×440 & iPad landscape peripherals warmly!)
  const flankBuildings = [
    { x: -16.8, z: -6.5, w: 6.0, h: 9.8, d: 7.4, wallBucket: buckets.redBrick, facing: 'right', seedBase: 9 },
    { x: -17.2, z: 1.8, w: 6.0, h: 8.6, d: 7.2, wallBucket: buckets.brownstone, facing: 'right', hasAwning: true, seedBase: 10 },
    { x: 16.8, z: -6.2, w: 6.0, h: 10.2, d: 7.4, wallBucket: buckets.brownstone, facing: 'left', hasAwning: true, seedBase: 11 },
    { x: 17.2, z: 2.0, w: 6.0, h: 8.4, d: 7.2, wallBucket: buckets.redBrick, facing: 'left', seedBase: 12 },
  ];
  for (const cfg of flankBuildings) addBuilding(cfg);

  // 5. Cozy Sloped Exterior Central Perk Striped Awning flush against the right outer wall
  for (let i = 0; i < 8; i += 1) {
    const b = i % 2 === 0 ? buckets.awningGreen : buckets.awningCream;
    const g = new THREE.BoxGeometry(1.32, 0.09, 0.9);
    g.rotateZ(-0.28);
    g.translate(8.92, 0.94, -3.5 + i * 0.94);
    b.push(normalizeStatic(g));
    g.dispose();
  }
  // Thin dark iron awning lip trim along outer edge
  pushBox(buckets.darkTrim, 0.08, 0.14, 7.62, 9.56, 0.74, -0.2);

  // Cozy ground-floor NYC shopfront windows across the street so Monica's window looks onto warm glowing
  // Greenwich Village storefronts even from the elevated Overview angle!
  for (const sx of [-1.4, -0.1, 1.2, 3.8, 5.4]) {
    windowInstances.push({
      pos: [sx, 0.95, -12.46],
      rotY: 0,
      sx: 1.05,
      sy: 1.25,
      seed: Math.abs(Math.round(sx * 10)) + 2, // Ensures lit amber glow in Evening mode
    });
  }

  // 6. Stylized Low-Poly Greenwich Village Street Trees (outside window & flanking sidewalks)
  const treeCoords = [
    [-5.8, -10.8, 1.0],
    [2.8, -10.6, 0.92],
    [9.4, -10.4, 1.05],
    [-11.4, -7.8, 0.95],
    [-11.2, 2.2, 1.0],
    [11.4, -7.2, 0.95],
    [11.6, 3.8, 0.88],
  ];
  for (const [tx, tz, sc] of treeCoords) {
    pushCyl(buckets.trunk, 0.14 * sc, 0.2 * sc, 2.2 * sc, 7, tx, -0.31 + 1.1 * sc, tz);
    pushIco(buckets.foliage, 1.05 * sc, 1, tx, -0.31 + 2.65 * sc, tz, 1.05, 0.92, 1.05);
    pushIco(buckets.foliage, 0.72 * sc, 1, tx + 0.55 * sc, -0.31 + 2.25 * sc, tz + 0.25 * sc);
    pushIco(buckets.foliage, 0.68 * sc, 1, tx - 0.5 * sc, -0.31 + 2.35 * sc, tz - 0.22 * sc);
  }

  // 7. Classic Wrought-Iron NYC Streetlamps (outside window + café corners)
  const lampCoords = [
    [-0.95, -9.8, 2.75], // Framed nicely inside Monica's window view in Overview!
    [6.6, -10.4, 3.94],
    [-10.6, -2.5, 3.94],
    [10.8, -1.8, 3.94],
    [10.6, 5.4, 3.94],
    [-10.6, 5.2, 3.94],
  ];
  const globePositions = [];
  for (const [lx, lz, globeY] of lampCoords) {
    const shaftH = globeY - 0.6;
    pushCyl(buckets.darkTrim, 0.14, 0.2, 0.62, 8, lx, 0.0, lz);
    pushCyl(buckets.darkTrim, 0.06, 0.09, shaftH, 8, lx, 0.31 + shaftH * 0.5, lz);
    pushCyl(buckets.darkTrim, 0.22, 0.08, 0.16, 8, lx, globeY - 0.24, lz);
    globePositions.push([lx, globeY, lz]);
  }

  // Build merged static materials & meshes (~10 merged meshes total for the entire city!)
  const matDefs = {
    brownstone: new THREE.MeshStandardMaterial({ color: '#8f5e48', roughness: 0.92 }),
    redBrick: new THREE.MeshStandardMaterial({ color: '#9e4c3b', roughness: 0.9 }),
    sandstone: new THREE.MeshStandardMaterial({ color: '#cbb79e', roughness: 0.88 }),
    darkTrim: new THREE.MeshStandardMaterial({ color: '#312c34', roughness: 0.76, metalness: 0.22 }),
    sidewalk: new THREE.MeshStandardMaterial({ color: '#b5a495', roughness: 0.95 }),
    street: new THREE.MeshStandardMaterial({ color: '#4d484d', roughness: 0.96 }),
    awningGreen: new THREE.MeshStandardMaterial({ color: '#245943', roughness: 0.78 }),
    awningCream: new THREE.MeshStandardMaterial({ color: '#f3e7d1', roughness: 0.82 }),
    trunk: new THREE.MeshStandardMaterial({ color: '#6b4a36', roughness: 0.9 }),
    foliage: new THREE.MeshStandardMaterial({ color: '#4f7d4c', roughness: 0.82 }),
  };

  for (const [key, geoms] of Object.entries(buckets)) {
    if (!geoms.length) continue;
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, matDefs[key]);
    mesh.name = `nyc_merged_${key}`;
    mesh.castShadow = false; // Zero shadow-pass cost for exterior scenery
    mesh.receiveShadow = false;
    group.add(mesh);
  }

  // 8. ONE single InstancedMesh for all ~140+ NYC apartment windows
  // MeshBasicMaterial multiplies directly by instanceColor: lit amber windows glow cleanly at night
  // while unlit rooms stay deep twilight indigo — at minimal mobile fragment shader cost!
  const winGeom = new THREE.PlaneGeometry(1, 1);
  const winMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
  });
  const windowsInstanced = new THREE.InstancedMesh(winGeom, winMat, windowInstances.length);
  windowsInstanced.name = 'nyc_instanced_windows';
  windowsInstanced.castShadow = false;
  windowsInstanced.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const dayWinPalette = [
    new THREE.Color('#8cb5cc'),
    new THREE.Color('#9ec2d4'),
    new THREE.Color('#7ca3bd'),
    new THREE.Color('#c7d6dc'),
  ];
  const eveningLitPalette = [
    new THREE.Color('#ffd37a'),
    new THREE.Color('#ffbd59'),
    new THREE.Color('#ffe5a8'),
    new THREE.Color('#ffaa4f'),
  ];
  const eveningDarkCol = new THREE.Color('#232036');

  windowInstances.forEach((inst, idx) => {
    dummy.position.set(inst.pos[0], inst.pos[1], inst.pos[2]);
    dummy.rotation.set(0, inst.rotY, 0);
    dummy.scale.set(inst.sx, inst.sy, 1);
    dummy.updateMatrix();
    windowsInstanced.setMatrixAt(idx, dummy.matrix);
    windowsInstanced.setColorAt(idx, dayWinPalette[inst.seed % dayWinPalette.length]);
  });
  windowsInstanced.instanceMatrix.needsUpdate = true;
  if (windowsInstanced.instanceColor) windowsInstanced.instanceColor.needsUpdate = true;
  group.add(windowsInstanced);

  // 9. ONE single InstancedMesh for glowing NYC streetlamp globes
  const globeGeom = new THREE.SphereGeometry(0.24, 10, 8);
  const globeMat = new THREE.MeshStandardMaterial({
    color: '#fff2d2',
    emissive: '#ffb652',
    emissiveIntensity: 0.22,
    roughness: 0.25,
  });
  const globesInstanced = new THREE.InstancedMesh(globeGeom, globeMat, globePositions.length);
  globesInstanced.name = 'nyc_instanced_lamp_globes';
  globePositions.forEach(([gx, gy, gz], idx) => {
    dummy.position.set(gx, gy, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1.15, 1);
    dummy.updateMatrix();
    globesInstanced.setMatrixAt(idx, dummy.matrix);
  });
  globesInstanced.instanceMatrix.needsUpdate = true;
  group.add(globesInstanced);

  // Subtle warm streetlamp light outside Monica's window in Evening Chill mode (no shadow casting!)
  const outsideStreetLight = new THREE.PointLight('#ffaa4c', 0, 14, 1.5);
  outsideStreetLight.position.set(-0.95, 2.8, -9.3);
  group.add(outsideStreetLight);

  // Freeze static transforms on all merged meshes & instanced scenery
  freezeStaticTransforms(group);

  return {
    group,
    setVisible(visible) {
      group.visible = Boolean(visible);
    },
    setLightingMode(mode) {
      const isEvening = mode === 'evening';
      if (isEvening) {
        sky.uniforms.uTopColor.value.set('#0e1026');
        sky.uniforms.uMidColor.value.set('#261d42');
        sky.uniforms.uHorizonColor.value.set('#63374b');
        sky.uniforms.uGroundColor.value.set('#181322');
        sky.uniforms.uStarIntensity.value = 1.0;

        windowInstances.forEach((inst, idx) => {
          // ~68% of NYC apartments warmly lit at dusk, ~32% cozy dark indigo
          const isLit = (inst.seed % 10) < 7;
          const c = isLit
            ? eveningLitPalette[inst.seed % eveningLitPalette.length]
            : eveningDarkCol;
          windowsInstanced.setColorAt(idx, c);
        });
        if (windowsInstanced.instanceColor) windowsInstanced.instanceColor.needsUpdate = true;

        globeMat.emissiveIntensity = 1.9;
        outsideStreetLight.intensity = 3.4;
      } else {
        sky.uniforms.uTopColor.value.set('#6ca6d4');
        sky.uniforms.uMidColor.value.set('#c8dce8');
        sky.uniforms.uHorizonColor.value.set('#f5d8bc');
        sky.uniforms.uGroundColor.value.set('#9c7f6c');
        sky.uniforms.uStarIntensity.value = 0.0;

        windowInstances.forEach((inst, idx) => {
          windowsInstanced.setColorAt(idx, dayWinPalette[inst.seed % dayWinPalette.length]);
        });
        if (windowsInstanced.instanceColor) windowsInstanced.instanceColor.needsUpdate = true;

        globeMat.emissiveIntensity = 0.22;
        outsideStreetLight.intensity = 0;
      }
    },
    dispose() {
      disposeObject3D(group);
    },
  };
}
