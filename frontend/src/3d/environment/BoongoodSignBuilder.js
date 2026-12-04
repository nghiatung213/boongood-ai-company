import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { disposeObject3D } from '../utils/dispose.js';

const LOGO_SVG_URL = './assets/boongood.svg';

/**
 * Renders the crisp lower subtitle bar ("×  F R I E N D S  ·  C E N T R A L   P E R K")
 * with the iconic Friends colored dots between letters.
 */
function createFriendsSubtitleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Deep espresso wood ribbon background
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#2b1b13');
  grad.addColorStop(0.5, '#3b251a');
  grad.addColorStop(1, '#2b1b13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  // Subtle brass inner rules
  ctx.strokeStyle = 'rgba(232, 193, 102, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 12);
  ctx.lineTo(996, 12);
  ctx.moveTo(28, 116);
  ctx.lineTo(996, 116);
  ctx.stroke();

  // "×   F · R · I · E · N · D · S   ·   CENTRAL PERK"
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const centerY = 66;
  const letters = ['F', 'R', 'I', 'E', 'N', 'D', 'S'];
  const dotColors = ['#e04f44', '#4aa3df', '#f4c542', '#e04f44', '#f4c542', '#4aa3df'];

  ctx.fillStyle = '#f2c872';
  ctx.font = '700 42px "Be Vietnam Pro", sans-serif';
  ctx.fillText('×', 120, centerY);

  const startX = 185;
  const stepX = 56;
  ctx.font = '700 48px Georgia, serif';
  letters.forEach((ch, idx) => {
    const lx = startX + idx * stepX;
    ctx.fillStyle = '#fff5e0';
    ctx.fillText(ch, lx, centerY);
    if (idx < letters.length - 1) {
      ctx.fillStyle = dotColors[idx % dotColors.length];
      ctx.beginPath();
      ctx.arc(lx + stepX * 0.5, centerY + 2, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Warm gold divider + Central Perk tag on right
  ctx.fillStyle = '#e8c166';
  ctx.font = '600 32px "Be Vietnam Pro", sans-serif';
  ctx.fillText('·   CENTRAL PERK', 748, centerY);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a soft warm radial halo texture placed behind the sign board
 * to create a cozy backlit glow against the brick wall in Evening Chill mode.
 */
function createBacklightHaloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(255, 206, 126, 0.88)');
  grad.addColorStop(0.45, 'rgba(255, 182, 92, 0.34)');
  grad.addColorStop(0.82, 'rgba(255, 165, 68, 0.06)');
  grad.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Normalizes a geometry for safe BufferGeometryUtils.mergeGeometries
 * (non-indexed, position + normal attributes only — saves VRAM & matches across all shapes).
 */
function normalizeForMerge(geom) {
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
 * Fallback: renders /assets/boongood.svg onto a high-res 1024×384 CanvasTexture
 * mounted on a sleek raised glossy acrylic relief plate so the logo NEVER fails.
 */
function buildSvgCanvasFallback(targetW, targetH) {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const drawFallbackText = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#145924';
      ctx.font = '800 132px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BoonGood', 512, 196);
      tex.needsUpdate = true;
    };

    const finishMesh = () => {
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        roughness: 0.32,
        metalness: 0.05,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 0.08,
      });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(targetW, targetH), mat);
      plate.position.set(0, 0, 0.032);
      resolve({ group: plate, materials: [mat] });
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const pad = 22;
      const availW = canvas.width - pad * 2;
      const availH = canvas.height - pad * 2;
      const ratio = Math.min(availW / Math.max(1, img.width), availH / Math.max(1, img.height));
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, (canvas.width - dw) * 0.5, (canvas.height - dh) * 0.5, dw, dh);
      tex.needsUpdate = true;
      finishMesh();
    };
    img.onerror = () => {
      drawFallbackText();
      finishMesh();
    };
    img.src = LOGO_SVG_URL;
  });
}

let cachedSvgLayersPromise = null;

/**
 * Fetches, extrudes, and merges /assets/boongood.svg into 5 color-grouped BufferGeometries ONCE,
 * allowing multiple 3D Boongood signs/logos in the scene to share the same GPU geometry buffers.
 */
function loadSharedBoongoodLayers() {
  if (cachedSvgLayersPromise) return cachedSvgLayersPromise;

  const loader = new SVGLoader();
  cachedSvgLayersPromise = new Promise((resolve, reject) => {
    loader.load(
      LOGO_SVG_URL,
      (data) => {
        try {
          const paths = data?.paths || [];
          if (!paths.length) {
            reject(new Error('SVG contains no paths'));
            return;
          }

          // Group extruded geometries by fill color while preserving SVG paint order Z-layering
          const buckets = new Map(); // hex -> { color, layerIdx, geoms: [] }
          let layerCursor = 0;

          for (const path of paths) {
            const fillStyle = path.userData?.style?.fill;
            if (!fillStyle || fillStyle === 'none') continue;

            const shapes = SVGLoader.createShapes(path);
            if (!shapes || !shapes.length) continue;

            const hex = `#${path.color.getHexString()}`;
            if (!buckets.has(hex)) {
              buckets.set(hex, {
                color: path.color.clone(),
                layerIdx: layerCursor++,
                geoms: [],
              });
            }
            const bucket = buckets.get(hex);

            for (const shape of shapes) {
              const rawGeom = new THREE.ExtrudeGeometry(shape, {
                depth: 6.2,
                bevelEnabled: true,
                bevelThickness: 0.65,
                bevelSize: 0.45,
                bevelSegments: 1,
                curveSegments: 2, // Traced SVG already has dense Bezier anchors; keeps mobile triangles lean
              });

              const normGeom = normalizeForMerge(rawGeom);
              rawGeom.dispose();

              normGeom.computeBoundingBox();
              const bb = normGeom.boundingBox;
              if (
                !bb ||
                !Number.isFinite(bb.min.x) ||
                !Number.isFinite(bb.max.x) ||
                bb.isEmpty()
              ) {
                normGeom.dispose();
                throw new Error('Malformed extruded SVG geometry');
              }
              bucket.geoms.push(normGeom);
            }
          }

          if (buckets.size === 0) {
            reject(new Error('No extrudable shapes produced from SVG'));
            return;
          }

          const totalBox = new THREE.Box3();
          for (const bucket of buckets.values()) {
            for (const g of bucket.geoms) {
              totalBox.union(g.boundingBox);
            }
          }
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          totalBox.getSize(size);
          totalBox.getCenter(center);

          if (size.x <= 0.001 || size.y <= 0.001) {
            reject(new Error('Degenerate SVG bounding box'));
            return;
          }

          const layers = [];
          for (const [hex, bucket] of buckets.entries()) {
            const merged = mergeGeometries(bucket.geoms, false);
            for (const g of bucket.geoms) g.dispose();
            if (!merged) {
              throw new Error(`Failed merging SVG color bucket ${hex}`);
            }

            // Tiny Z offset in SVG paint order prevents Z-fighting on overlapping regions
            merged.translate(0, 0, bucket.layerIdx * 0.45);
            merged.computeBoundingSphere();

            layers.push({
              hex,
              color: bucket.color,
              geometry: merged,
            });
          }

          resolve({ layers, size, center });
        } catch (err) {
          cachedSvgLayersPromise = null;
          reject(err);
        }
      },
      undefined,
      (err) => {
        cachedSvgLayersPromise = null;
        reject(err);
      }
    );
  });

  return cachedSvgLayersPromise;
}

/**
 * Instantiates a 3D extruded Boongood logo group sharing cached SVG geometries.
 */
async function buildExtrudedSvgLogo(targetW, targetH, { depthScale = 1.0, zOffset = 0.008 } = {}) {
  const { layers, size, center } = await loadSharedBoongoodLayers();
  const uniformScale = Math.min(targetW / size.x, targetH / size.y);
  const logoGroup = new THREE.Group();
  logoGroup.name = 'boongood_svg_3d_logo';
  const materials = [];

  const innerPivot = new THREE.Group();
  innerPivot.scale.set(uniformScale, -uniformScale, uniformScale * depthScale);
  innerPivot.position.set(
    -center.x * uniformScale,
    center.y * uniformScale,
    zOffset
  );

  for (const layer of layers) {
    const mat = new THREE.MeshStandardMaterial({
      color: layer.color,
      emissive: layer.color,
      emissiveIntensity: 0.07,
      roughness: 0.34,
      metalness: 0.08,
    });
    materials.push(mat);

    const mesh = new THREE.Mesh(layer.geometry, mat);
    mesh.name = `boongood_logo_layer_${layer.hex.slice(1)}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    innerPivot.add(mesh);
  }

  logoGroup.add(innerPivot);
  return { group: logoGroup, materials };
}

/**
 * Builds the hero 3D "BOONGOOD × FRIENDS" wall signboard for the Central Perk brick wall:
 * - Dark espresso-walnut beveled backing plaque + warm brushed-brass frame & corner studs
 * - Warm cream illuminated inner panel so dark green/lime/orange/gold Boongood SVG pops sharply
 * - 3D extruded /assets/boongood.svg logo (merged to 5 draw calls) with automatic Canvas fallback
 * - "× F·R·I·E·N·D·S · CENTRAL PERK" espresso-gold lower ribbon
 * - Warm golden backlight halo & emissive boost synced to Day / Evening Chill modes
 */
export function buildBoongoodWallSign() {
  const group = new THREE.Group();
  group.name = 'boongood_friends_3d_sign';

  const boardW = 3.44;
  const boardH = 1.24;
  const boardD = 0.085;

  const walnutMat = new THREE.MeshStandardMaterial({
    color: '#342016',
    roughness: 0.62,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d8ab54',
    roughness: 0.3,
    metalness: 0.72,
    emissive: '#8f6320',
    emissiveIntensity: 0.06,
  });
  const creamPanelMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea',
    emissive: '#ffe7be',
    emissiveIntensity: 0.1,
    roughness: 0.55,
    metalness: 0.02,
  });

  // 1. Warm backlit halo behind the signboard against the brick wall
  const haloMat = new THREE.MeshBasicMaterial({
    map: createBacklightHaloTexture(),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(boardW + 1.05, boardH + 0.78), haloMat);
  haloPlane.position.set(0, 0, -boardD * 0.45);
  group.add(haloPlane);

  // 2. Dark espresso-walnut architectural backing slab
  const backSlab = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, boardD), walnutMat);
  backSlab.castShadow = true;
  backSlab.receiveShadow = true;
  group.add(backSlab);

  // 3. Brushed-brass perimeter molding rails (merged into 1 draw call!)
  const railGeoms = [];
  const railT = 0.052;
  const railD = 0.048;
  const addRail = (w, h, x, y) => {
    const g = new THREE.BoxGeometry(w, h, railD);
    g.translate(x, y, boardD * 0.5 + railD * 0.35);
    railGeoms.push(normalizeForMerge(g));
    g.dispose();
  };
  addRail(boardW + 0.02, railT, 0, boardH * 0.5 - railT * 0.5);
  addRail(boardW + 0.02, railT, 0, -boardH * 0.5 + railT * 0.5);
  addRail(railT, boardH - railT * 1.6, -boardW * 0.5 + railT * 0.5, 0);
  addRail(railT, boardH - railT * 1.6, boardW * 0.5 - railT * 0.5, 0);

  // 4 corner brass mounting studs merged into same brass draw call
  for (const [cx, cy] of [
    [-boardW * 0.5 + 0.09, boardH * 0.5 - 0.09],
    [boardW * 0.5 - 0.09, boardH * 0.5 - 0.09],
    [-boardW * 0.5 + 0.09, -boardH * 0.5 + 0.09],
    [boardW * 0.5 - 0.09, -boardH * 0.5 + 0.09],
  ]) {
    const stud = new THREE.CylinderGeometry(0.024, 0.024, 0.036, 10);
    stud.rotateX(Math.PI / 2);
    stud.translate(cx, cy, boardD * 0.5 + 0.042);
    railGeoms.push(normalizeForMerge(stud));
    stud.dispose();
  }
  const mergedBrassFrame = mergeGeometries(railGeoms, false);
  for (const g of railGeoms) g.dispose();
  const brassFrameMesh = new THREE.Mesh(mergedBrassFrame, brassMat);
  group.add(brassFrameMesh);

  // 4. Warm cream-ivory illuminated inner lightbox panel (upper 73% of sign for 3D Boongood logo)
  const panelW = boardW - 0.16;
  const logoPanelH = 0.84;
  const logoPanelY = 0.13;
  const creamPanel = new THREE.Mesh(new THREE.BoxGeometry(panelW, logoPanelH, 0.022), creamPanelMat);
  creamPanel.position.set(0, logoPanelY, boardD * 0.5 + 0.008);
  group.add(creamPanel);

  // 5. Espresso-and-gold lower subtitle strip ("× F·R·I·E·N·D·S · CENTRAL PERK")
  const subTex = createFriendsSubtitleTexture();
  const subMat = new THREE.MeshStandardMaterial({
    map: subTex,
    emissive: '#ffe0a3',
    emissiveMap: subTex,
    emissiveIntensity: 0.18,
    roughness: 0.42,
  });
  const subStrip = new THREE.Mesh(new THREE.PlaneGeometry(panelW, 0.25), subMat);
  subStrip.position.set(0, -0.43, boardD * 0.5 + 0.022);
  group.add(subStrip);

  // 6. Subtle brass gallery spotlight bar perched cleanly along top edge of the signboard
  const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.85, 10), brassMat);
  lampBar.rotation.z = Math.PI / 2;
  lampBar.position.set(0, boardH * 0.5 + 0.075, 0.19);
  group.add(lampBar);
  for (const armX of [-0.62, 0.62]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), brassMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(armX, boardH * 0.5 + 0.075, 0.08);
    group.add(arm);
  }

  // Mount container for the async 3D extruded Boongood SVG logo (or safe Canvas fallback)
  const logoAnchor = new THREE.Group();
  logoAnchor.position.set(0, logoPanelY, boardD * 0.5 + 0.02);
  group.add(logoAnchor);

  let logoMaterials = [];
  let renderMode = 'loading';
  let currentLighting = 'day';
  let disposed = false;

  function applyLightingToLogo(isEvening) {
    for (const mat of logoMaterials) {
      mat.emissiveIntensity = isEvening ? 0.26 : 0.07;
    }
  }

  const targetLogoW = panelW - 0.34; // ~2.94m
  const targetLogoH = logoPanelH - 0.1; // ~0.74m

  function tagLogoMeshes(root, kind) {
    root.userData.boongoodLogo = kind;
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.boongoodLogo = kind;
      }
    });
  }
  tagLogoMeshes(group, 'wall_main');

  const ready = buildExtrudedSvgLogo(targetLogoW, targetLogoH)
    .then(({ group: svgGroup, materials }) => {
      if (disposed) {
        disposeObject3D(svgGroup);
        return 'disposed';
      }
      logoAnchor.add(svgGroup);
      tagLogoMeshes(svgGroup, 'wall_main');
      logoMaterials = materials;
      renderMode = '3d_extruded';
      applyLightingToLogo(currentLighting === 'evening');
      return renderMode;
    })
    .catch(async () => {
      const { group: fallbackMesh, materials } = await buildSvgCanvasFallback(targetLogoW, targetLogoH);
      if (disposed) {
        disposeObject3D(fallbackMesh);
        return 'disposed';
      }
      logoAnchor.add(fallbackMesh);
      tagLogoMeshes(fallbackMesh, 'wall_main');
      logoMaterials = materials;
      renderMode = 'canvas_fallback';
      applyLightingToLogo(currentLighting === 'evening');
      return renderMode;
    });

  return {
    group,
    ready,
    getMode: () => renderMode,
    setLightingMode(mode) {
      currentLighting = mode === 'evening' ? 'evening' : 'day';
      const isEvening = currentLighting === 'evening';
      creamPanelMat.emissiveIntensity = isEvening ? 0.52 : 0.1;
      subMat.emissiveIntensity = isEvening ? 0.62 : 0.18;
      brassMat.emissiveIntensity = isEvening ? 0.22 : 0.06;
      haloMat.opacity = isEvening ? 0.78 : 0.22;
      applyLightingToLogo(isEvening);
    },
    dispose() {
      disposed = true;
      disposeObject3D(group);
    },
  };
}

/**
 * Builds a frameless sculptural 3D extruded Boongood logo for the left lavender wall,
 * reusing the cached SVG geometries (0 extra GPU geometry uploads) with bold relief depth,
 * a soft backlit wall glow halo, and Day/Evening lighting sync.
 */
export function buildFloatingBoongoodWallArt({
  targetW = 1.68,
  targetH = 0.64,
  depthScale = 4.4,
} = {}) {
  const group = new THREE.Group();
  group.name = 'boongood_left_wall_3d_art';

  // Soft warm ambient halo behind the floating 3D letters against the lavender wall
  const haloMat = new THREE.MeshBasicMaterial({
    map: createBacklightHaloTexture(),
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(targetW + 0.55, targetH + 0.45), haloMat);
  haloPlane.position.set(0, 0, -0.025);
  group.add(haloPlane);

  const logoAnchor = new THREE.Group();
  group.add(logoAnchor);

  let logoMaterials = [];
  let renderMode = 'loading';
  let currentLighting = 'day';
  let disposed = false;

  function applyLightingToLogo(isEvening) {
    for (const mat of logoMaterials) {
      mat.emissiveIntensity = isEvening ? 0.38 : 0.14;
    }
  }

  function tagFloatingMeshes(root) {
    root.userData.boongoodLogo = 'wall_left';
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.boongoodLogo = 'wall_left';
      }
    });
  }
  tagFloatingMeshes(group);

  const ready = buildExtrudedSvgLogo(targetW, targetH, { depthScale, zOffset: 0.0 })
    .then(({ group: svgGroup, materials }) => {
      if (disposed) {
        disposeObject3D(svgGroup);
        return 'disposed';
      }
      logoAnchor.add(svgGroup);
      tagFloatingMeshes(svgGroup);
      logoMaterials = materials;
      renderMode = '3d_extruded';
      applyLightingToLogo(currentLighting === 'evening');
      return renderMode;
    })
    .catch(async () => {
      const { group: fallbackMesh, materials } = await buildSvgCanvasFallback(targetW, targetH);
      if (disposed) {
        disposeObject3D(fallbackMesh);
        return 'disposed';
      }
      logoAnchor.add(fallbackMesh);
      tagFloatingMeshes(fallbackMesh);
      logoMaterials = materials;
      renderMode = 'canvas_fallback';
      applyLightingToLogo(currentLighting === 'evening');
      return renderMode;
    });

  return {
    group,
    ready,
    getMode: () => renderMode,
    setLightingMode(mode) {
      currentLighting = mode === 'evening' ? 'evening' : 'day';
      const isEvening = currentLighting === 'evening';
      haloMat.opacity = isEvening ? 0.72 : 0.32;
      applyLightingToLogo(isEvening);
    },
    dispose() {
      disposed = true;
      disposeObject3D(group);
    },
  };
}
