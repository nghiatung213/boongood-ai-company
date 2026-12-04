import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PixelArtTextureManager } from './PixelArtTexture.js';
import { disposeObject3D } from '../utils/dispose.js';

function normBox(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const out = g.index ? g.toNonIndexed() : g.clone();
  g.dispose();
  for (const attr of Object.keys(out.attributes)) {
    if (attr !== 'position' && attr !== 'normal') out.deleteAttribute(attr);
  }
  return out;
}

function createPlaqueTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d9b15f';
  ctx.fillRect(0, 0, 256, 48);
  ctx.strokeStyle = '#7c5720';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 42);
  ctx.fillStyle = '#332010';
  ctx.font = '700 22px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Sếp Bông ♥ Harry', 128, 25);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Interactive 3D Couple Pixel Gallery Frame mounted right to the left of the
 * 3D Boongood × Friends logo on the main brick wall:
 * - Warm walnut & brushed gold merged outer frame + cream passepartout mat
 * - Razor-sharp NearestFilter Pixel Art CanvasTexture of Gloria & Harry's photos
 * - Subtle brass picture spotlight on top that warms softly in Evening Chill mode
 * - Tagged with userData.galleryFrame = true for click interaction
 */
export function buildCoupleGalleryFrame() {
  const group = new THREE.Group();
  group.name = 'couple_pixel_gallery_frame';

  const pixelManager = new PixelArtTextureManager({ pixelW: 64, pixelH: 50 });

  const frameW = 1.38;
  const frameH = 1.1;
  const frameD = 0.08;
  const border = 0.082;

  const walnutMat = new THREE.MeshStandardMaterial({
    color: '#4f3222',
    roughness: 0.52,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#dfb257',
    roughness: 0.28,
    metalness: 0.72,
    emissive: '#8f631e',
    emissiveIntensity: 0.08,
  });
  const creamMatMat = new THREE.MeshStandardMaterial({
    color: '#fbf3e4',
    emissive: '#ffe9c4',
    emissiveIntensity: 0.06,
    roughness: 0.78,
  });

  // 1. Merged dark-walnut backing + outer molding rails (1 draw call!)
  const woodParts = [
    normBox(frameW, frameH, frameD * 0.6, 0, 0, 0),
    normBox(frameW, border, frameD, 0, frameH * 0.5 - border * 0.5, frameD * 0.25),
    normBox(frameW, border, frameD, 0, -frameH * 0.5 + border * 0.5, frameD * 0.25),
    normBox(border, frameH - border * 1.8, frameD, -frameW * 0.5 + border * 0.5, 0, frameD * 0.25),
    normBox(border, frameH - border * 1.8, frameD, frameW * 0.5 - border * 0.5, 0, frameD * 0.25),
  ];
  const mergedWood = mergeGeometries(woodParts, false);
  for (const g of woodParts) g.dispose();
  const frameMesh = new THREE.Mesh(mergedWood, walnutMat);
  frameMesh.castShadow = true;
  group.add(frameMesh);

  // 2. Merged warm gold inner trim + gallery picture spotlight bar (1 draw call!)
  const innerW = frameW - border * 2;
  const innerH = frameH - border * 2;
  const trimT = 0.024;
  const goldParts = [
    normBox(innerW + 0.01, trimT, 0.03, 0, innerH * 0.5 - trimT * 0.5, frameD * 0.45),
    normBox(innerW + 0.01, trimT, 0.03, 0, -innerH * 0.5 + trimT * 0.5, frameD * 0.45),
    normBox(trimT, innerH, 0.03, -innerW * 0.5 + trimT * 0.5, 0, frameD * 0.45),
    normBox(trimT, innerH, 0.03, innerW * 0.5 - trimT * 0.5, 0, frameD * 0.45),
    // Sleek overhead brass gallery lamp bar + bracket arm
    normBox(0.62, 0.038, 0.048, 0, frameH * 0.5 + 0.085, 0.16),
    normBox(0.032, 0.032, 0.16, 0, frameH * 0.5 + 0.085, 0.06),
  ];
  const mergedGold = mergeGeometries(goldParts, false);
  for (const g of goldParts) g.dispose();
  const goldMesh = new THREE.Mesh(mergedGold, goldMat);
  group.add(goldMesh);

  // Warm soft gallery lamp glow strip underneath the overhead lamp bar
  const lampGlowMat = new THREE.MeshBasicMaterial({
    color: '#ffdf9e',
    transparent: true,
    opacity: 0.35,
  });
  const lampGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.032), lampGlowMat);
  lampGlow.rotation.x = Math.PI / 2;
  lampGlow.position.set(0, frameH * 0.5 + 0.064, 0.16);
  group.add(lampGlow);

  // 3. Soft cream passepartout mat inside frame
  const matBoard = new THREE.Mesh(new THREE.PlaneGeometry(innerW - 0.03, innerH - 0.03), creamMatMat);
  matBoard.position.set(0, 0.01, frameD * 0.38);
  group.add(matBoard);

  // 4. Crisp Pixel Art Couple Canvas Plane (NearestFilter, zero blur!)
  const artMat = new THREE.MeshStandardMaterial({
    map: pixelManager.wallTexture,
    emissive: '#fff4df',
    emissiveMap: pixelManager.wallTexture,
    emissiveIntensity: 0.08,
    roughness: 0.46,
    metalness: 0.02,
  });
  const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(innerW - 0.14, innerH - 0.17), artMat);
  artMesh.position.set(0, 0.025, frameD * 0.44);
  group.add(artMesh);

  // 5. Little engraved brass nameplate along bottom frame edge ("Sếp Bông ♥ Harry")
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: createPlaqueTexture(),
    roughness: 0.34,
    metalness: 0.35,
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.095), plaqueMat);
  plaque.position.set(0, -frameH * 0.5 + 0.042, frameD * 0.77);
  group.add(plaque);

  // Tag all meshes for instant click raycast detection
  group.userData.galleryFrame = true;
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.galleryFrame = true;
    }
  });

  // Load initial photo #0 onto the wall frame immediately
  const ready = pixelManager.setActivePhotoIndex(0);

  return {
    group,
    pixelManager,
    ready,
    setPhotoIndex(idx) {
      return pixelManager.setActivePhotoIndex(idx);
    },
    setLightingMode(mode) {
      const isEvening = mode === 'evening';
      goldMat.emissiveIntensity = isEvening ? 0.28 : 0.08;
      creamMatMat.emissiveIntensity = isEvening ? 0.32 : 0.06;
      artMat.emissiveIntensity = isEvening ? 0.46 : 0.08;
      lampGlowMat.opacity = isEvening ? 0.95 : 0.35;
    },
    getWorldCenter(target = new THREE.Vector3()) {
      return group.getWorldPosition(target);
    },
    dispose() {
      pixelManager.dispose();
      disposeObject3D(group);
    },
  };
}
