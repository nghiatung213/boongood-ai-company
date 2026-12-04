import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FaceTextureManager } from '../FaceTextureManager.js';
import { createChibiBase, HEAD_RADIUS } from '../ChibiBaseBuilder.js';
import {
  createFittedHairCap,
  createOutwardSkirtGeometry,
  createTaperedHairStrand,
  createTorsoGarmentTexture,
} from '../HairSculptHelpers.js';
import { createCoffeeMugProp, createTabletProp } from '../HandheldProps.js';
import { AgentRig } from '../AgentRig.js';

function normalizeMerged(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Generates a delicate sheer floral lace chiffon CanvasTexture for Gloria's Áo dài sleeves
 * (rendered semi-transparent opacity 0.85 over warm inner arms).
 */
function createWhiteLaceSleeveTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Soft sheer white chiffon base
  ctx.fillStyle = '#fcfaf6';
  ctx.fillRect(0, 0, 256, 256);

  // Delicate stitched floral lace eyelets & embroidery swirls
  ctx.strokeStyle = 'rgba(225, 220, 214, 0.72)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 256; y += 32) {
    const shift = (Math.floor(y / 32) % 2) * 16;
    for (let x = 16; x < 256; x += 32) {
      const cx = (x + shift) % 256;
      ctx.beginPath();
      ctx.arc(cx, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let p = 0; p < 5; p += 1) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 8, y + Math.sin(a) * 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Scalloped lace cuff border along bottom edge
  ctx.fillStyle = '#ffffff';
  for (let x = 0; x < 256; x += 16) {
    ctx.beginPath();
    ctx.arc(x + 8, 246, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds Gloria's Vinyl Chibi 3D Avatar strictly from docs/references/gloria_ref.jpg:
 * - Warm fair skin, happy smiling curved eyes, gentle blush, tiny white pearl stud earrings
 * - Glossy jet-black wispy side-parted bangs + voluminous mermaid waves over both shoulders
 * - Twin symmetrical white floral + wispy white feather hairpieces on both temples
 * - Modernized White Áo Dài: pearl-beaded collar, feathered shoulder epaulets, sheer lace chiffon
 *   sleeves (opacity 0.85), round embroidered chest yoke + circular white khánh pendant,
 *   flowing white silk front flap draping gently over the windowsill bench & white silk trousers.
 */
function applyGloriaStyle(parts, meta) {
  const { torsoMat, outfitGroup, headPivot, hairGroup, leftArm, rightArm, leftLeg, rightLeg, skinMat, headCenterY } = parts;

  const hairMat = new THREE.MeshStandardMaterial({
    color: meta.hairColor,
    roughness: 0.36,
    metalness: 0.08,
  });
  const hairSheenMat = new THREE.MeshStandardMaterial({
    color: meta.hairHighlight,
    roughness: 0.32,
    metalness: 0.12,
  });
  const pearlMat = new THREE.MeshStandardMaterial({
    color: '#fffcf5',
    roughness: 0.22,
    metalness: 0.18,
  });
  const whiteSilkMat = new THREE.MeshStandardMaterial({
    color: '#fbf9f5',
    roughness: 0.56,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const featherMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#f5efe6',
    emissiveIntensity: 0.08,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  // 1. White Áo Dài Silk Bodice Texture (floral lace chest yoke + vertical cord + circular white khánh!)
  const aoDaiTex = createTorsoGarmentTexture((ctx, w, h) => {
    ctx.fillStyle = '#fbf9f5';
    ctx.fillRect(0, 0, w, h);

    // Subtle tonal jacquard sheen lines
    ctx.strokeStyle = 'rgba(228, 222, 214, 0.42)';
    ctx.lineWidth = 2;
    for (let y = 18; y < h; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.25, y + 6, w * 0.75, y - 6, w, y);
      ctx.stroke();
    }

    const cx = w * 0.5;
    // Delicate round embroidered lace yoke medallion on upper chest
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = 'rgba(216, 210, 202, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, 82, 54, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fine embroidered petal dots inside lace medallion
    ctx.fillStyle = 'rgba(232, 228, 222, 0.8)';
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 34, 82 + Math.sin(a) * 26, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thin vertical silk cord dropping to circular white jade/lace khánh ornament
    ctx.strokeStyle = '#dcd7cf';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, 124);
    ctx.lineTo(cx, 162);
    ctx.stroke();

    // Circular white khánh medallion with traditional lattice cutout lines
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#d3cdc4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, 178, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, 178);
    ctx.lineTo(cx + 10, 178);
    ctx.moveTo(cx, 168);
    ctx.lineTo(cx, 188);
    ctx.stroke();

    // Tiny vertical tassel drop below khánh
    ctx.beginPath();
    ctx.moveTo(cx, 195);
    ctx.lineTo(cx, 212);
    ctx.stroke();
  });

  torsoMat.color.set('#ffffff');
  torsoMat.map = aoDaiTex;
  torsoMat.roughness = 0.56;
  torsoMat.needsUpdate = true;

  // 2. 3D Pearl-beaded collar trim encircling neckline (merged into 1 draw call!)
  const pearlGeoms = [];
  const pearlCount = 16;
  for (let i = 0; i < pearlCount; i += 1) {
    const a = (i / pearlCount) * Math.PI * 2;
    const g = new THREE.SphereGeometry(0.017, 8, 6);
    g.translate(Math.cos(a) * 0.132, 0.482, Math.sin(a) * 0.106);
    pearlGeoms.push(normalizeMerged(g));
    g.dispose();
  }
  // Tiny 3D khánh relief disc on front chest
  const khanhDisk = new THREE.CylinderGeometry(0.04, 0.04, 0.014, 14);
  khanhDisk.rotateX(Math.PI / 2);
  khanhDisk.translate(0, 0.185, 0.205);
  pearlGeoms.push(normalizeMerged(khanhDisk));
  khanhDisk.dispose();

  const mergedPearls = mergeGeometries(pearlGeoms, false);
  for (const g of pearlGeoms) g.dispose();
  const pearlCollarMesh = new THREE.Mesh(mergedPearls, pearlMat);
  outfitGroup.add(pearlCollarMesh);

  // 3. Feathered white shoulder epaulets (cầu vai lông vũ trắng xòe nhẹ — merged into 1 draw call!)
  const epauletGeoms = [];
  for (const side of [-1, 1]) {
    // Soft puffy bridal shoulder cap
    const puff = new THREE.SphereGeometry(0.074, 10, 8);
    puff.scale(1.12, 0.72, 0.94);
    puff.translate(side * 0.242, 0.455, 0.0);
    epauletGeoms.push(normalizeMerged(puff));
    puff.dispose();

    // 6 soft airy feather plumes fanning delicately from each shoulder cap (gloria_ref.jpg!)
    for (let f = 0; f < 6; f += 1) {
      const spread = (f - 2.5) * 0.22;
      const plume = new THREE.SphereGeometry(0.036, 7, 6);
      plume.scale(0.42, 1.55, 0.28);
      plume.rotateZ(side * (-0.88 - (f % 3) * 0.16));
      plume.rotateY(spread * 0.65);
      plume.translate(
        side * (0.282 + Math.abs(spread) * 0.03),
        0.472 + (2.5 - Math.abs(f - 2.5)) * 0.012,
        spread * 0.095
      );
      epauletGeoms.push(normalizeMerged(plume));
      plume.dispose();
    }
  }
  const mergedEpaulets = mergeGeometries(epauletGeoms, false);
  for (const g of epauletGeoms) g.dispose();
  const epauletsMesh = new THREE.Mesh(mergedEpaulets, featherMat);
  outfitGroup.add(epauletsMesh);

  // 4. Semi-transparent white lace chiffon sleeves (opacity 0.85) over slim warm-skin inner arms!
  const laceSleeveTex = createWhiteLaceSleeveTexture();
  const chiffonSleeveMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: laceSleeveTex,
    transparent: true,
    opacity: 0.85,
    roughness: 0.58,
    metalness: 0.02,
  });

  for (const arm of [leftArm, rightArm]) {
    // Inner warm-skin arm visible subtly through translucent chiffon sleeve
    const innerArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.2, 6, 10), skinMat);
    innerArm.position.y = -0.135;
    arm.armPivot.add(innerArm);

    arm.armMesh.material.dispose();
    arm.armMesh.material = chiffonSleeveMat;
    arm.sleeveMat = chiffonSleeveMat;
    arm.armMesh.scale.set(1.06, 1.02, 1.06);
  }

  // 5. Flowing white silk Áo dài waist flare + gracefully draped front panel over the windowsill edge!
  const waistFlounce = new THREE.Mesh(
    createOutwardSkirtGeometry(-0.11, 0.13, 0.27, 0.22, 24),
    whiteSilkMat
  );
  outfitGroup.add(waistFlounce);

  // Curved front Áo dài flap draping smoothly over Gloria's lap & hanging softly between/over her knees
  const frontFlapShape = new THREE.Shape();
  frontFlapShape.moveTo(-0.145, 0);
  frontFlapShape.quadraticCurveTo(-0.175, -0.18, -0.185, -0.36);
  frontFlapShape.quadraticCurveTo(0, -0.41, 0.185, -0.36);
  frontFlapShape.quadraticCurveTo(0.175, -0.18, 0.145, 0);
  frontFlapShape.closePath();
  const frontFlapGeo = new THREE.ShapeGeometry(frontFlapShape, 12);
  const fPos = frontFlapGeo.attributes.position;
  for (let i = 0; i < fPos.count; i += 1) {
    const y = fPos.getY(i); // 0 .. -0.41
    const t = Math.min(1, Math.abs(y) / 0.41);
    const zCurve = 0.2 + Math.sin(t * Math.PI * 0.55) * 0.145;
    const yDrop = y * 0.88;
    fPos.setY(i, yDrop);
    fPos.setZ(i, zCurve);
  }
  frontFlapGeo.computeVertexNormals();
  const frontFlap = new THREE.Mesh(frontFlapGeo, whiteSilkMat);
  frontFlap.position.set(0, 0.04, 0.01);
  outfitGroup.add(frontFlap);

  // White silk wide trousers & dainty pearl-cream shoes
  leftLeg.legMat.color.set('#f5f1ea');
  rightLeg.legMat.color.set('#f5f1ea');
  leftLeg.shoeMat.color.set('#f4ebe0');
  rightLeg.shoeMat.color.set('#f4ebe0');
  leftLeg.soleMat.color.set('#dfccb6');
  rightLeg.soleMat.color.set('#dfccb6');

  // 6. Tiny white pearl stud earrings on both ears
  for (const side of [-1, 1]) {
    const earring = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), pearlMat);
    earring.position.set(side * 0.41, headCenterY - 0.1, 0.02);
    headPivot.add(earring);
  }

  // 7. Glossy Jet-Black Hair: Soft Side-Parted Wispy Bangs + Voluminous Mermaid Waves!
  hairGroup.add(
    createFittedHairCap(hairMat, {
      radius: 0.436,
      tiltBack: 0.56,
      thetaLength: Math.PI * 0.6,
      scaleX: 1.06,
      scaleY: 0.96,
      scaleZ: 1.07,
      offsetY: 0.036,
      offsetZ: -0.024,
    })
  );

  // Soft asymmetrical wispy side-parted bangs sweeping gracefully right across upper forehead (gloria_ref.jpg!)
  const bangCurves = [
    [
      new THREE.Vector3(-0.14, 0.34, 0.23),
      new THREE.Vector3(0.04, 0.27, 0.36),
      new THREE.Vector3(0.24, 0.18, 0.35),
      new THREE.Vector3(0.36, 0.07, 0.27),
    ],
    [
      new THREE.Vector3(-0.18, 0.32, 0.25),
      new THREE.Vector3(-0.04, 0.23, 0.38),
      new THREE.Vector3(0.11, 0.15, 0.4),
    ],
    [
      new THREE.Vector3(-0.16, 0.34, 0.22),
      new THREE.Vector3(-0.29, 0.24, 0.31),
      new THREE.Vector3(-0.39, 0.09, 0.25),
    ],
  ];
  bangCurves.forEach((pts, idx) => {
    hairGroup.add(
      createTaperedHairStrand(pts, {
        rootRadius: 0.056,
        midRadius: idx === 1 ? 0.044 : 0.068,
        tipRadius: 0.012,
        tubularSegments: 14,
        radialSegments: 8,
        flattenZ: 0.65,
        material: idx % 2 === 0 ? hairMat : hairSheenMat,
      })
    );
  });

  // Voluminous cascading glossy black mermaid-wave locks framing BOTH cheeks & flowing seamlessly over shoulders!
  for (const side of [-1, 1]) {
    // Inner cheek-hugging wave connecting temples smoothly into shoulder waves (no pigtail gap!)
    hairGroup.add(
      createTaperedHairStrand(
        [
          new THREE.Vector3(side * 0.27, 0.27, 0.12),
          new THREE.Vector3(side * 0.39, 0.06, 0.1),
          new THREE.Vector3(side * 0.41, -0.14, 0.14),
          new THREE.Vector3(side * 0.35, -0.34, 0.16),
          new THREE.Vector3(side * 0.37, -0.52, 0.13),
        ],
        {
          rootRadius: 0.076,
          midRadius: 0.098,
          tipRadius: 0.028,
          tubularSegments: 18,
          radialSegments: 8,
          material: hairMat,
        }
      )
    );
    // Primary lush S-wave front lock resting over shoulder/chest
    hairGroup.add(
      createTaperedHairStrand(
        [
          new THREE.Vector3(side * 0.26, 0.26, 0.18),
          new THREE.Vector3(side * 0.43, 0.06, 0.16),
          new THREE.Vector3(side * 0.46, -0.12, 0.2),
          new THREE.Vector3(side * 0.39, -0.3, 0.21),
          new THREE.Vector3(side * 0.42, -0.48, 0.16),
          new THREE.Vector3(side * 0.33, -0.62, 0.12),
        ],
        {
          rootRadius: 0.074,
          midRadius: 0.104,
          tipRadius: 0.026,
          tubularSegments: 20,
          radialSegments: 9,
          material: hairMat,
        }
      )
    );
    // Secondary wave volume behind primary lock for rich mermaid silhouette
    hairGroup.add(
      createTaperedHairStrand(
        [
          new THREE.Vector3(side * 0.31, 0.21, -0.02),
          new THREE.Vector3(side * 0.45, -0.02, 0.0),
          new THREE.Vector3(side * 0.41, -0.24, 0.03),
          new THREE.Vector3(side * 0.44, -0.46, -0.01),
          new THREE.Vector3(side * 0.36, -0.63, -0.04),
        ],
        {
          rootRadius: 0.082,
          midRadius: 0.106,
          tipRadius: 0.026,
          tubularSegments: 18,
          radialSegments: 8,
          material: hairSheenMat,
        }
      )
    );
  }

  // Lush wavy back hair curtain filling behind neck & shoulders
  for (const ang of [-0.72, -0.36, 0, 0.36, 0.72]) {
    const sx = Math.sin(ang) * 0.37;
    const sz = -Math.cos(ang) * 0.35 - 0.02;
    hairGroup.add(
      createTaperedHairStrand(
        [
          new THREE.Vector3(sx * 0.88, 0.18, sz * 0.9),
          new THREE.Vector3(sx * 1.1, -0.08, sz - 0.04),
          new THREE.Vector3(sx * 1.02, -0.34, sz + 0.02),
          new THREE.Vector3(sx * 1.06, -0.58, sz - 0.04),
        ],
        {
          rootRadius: 0.09,
          midRadius: 0.108,
          tipRadius: 0.028,
          tubularSegments: 14,
          radialSegments: 8,
          material: hairMat,
        }
      )
    );
  }

  // 8. Twin symmetrical white floral & soft airy feather hairpieces above BOTH temples (gloria_ref.jpg!)
  const clipGeoms = [];
  for (const side of [-1, 1]) {
    const baseX = side * 0.38;
    const baseY = 0.21;
    const baseZ = 0.17;

    // 3 tiny delicate white flower rosettes per clip
    for (const [ox, oy, oz] of [
      [0, 0.03, 0.02],
      [side * 0.035, -0.02, 0.0],
      [side * 0.018, -0.07, 0.01],
    ]) {
      for (let p = 0; p < 4; p += 1) {
        const a = (p / 4) * Math.PI * 2;
        const pet = new THREE.SphereGeometry(0.023, 7, 6);
        pet.scale(1.0, 1.0, 0.45);
        pet.translate(baseX + ox + Math.cos(a) * 0.018, baseY + oy + Math.sin(a) * 0.018, baseZ + oz);
        clipGeoms.push(normalizeMerged(pet));
        pet.dispose();
      }
    }

    // 4 soft graceful white feather petals fanning delicately upward/outward from each hairpiece
    for (let f = 0; f < 4; f += 1) {
      const feather = new THREE.SphereGeometry(0.028, 7, 6);
      feather.scale(0.38, 1.65, 0.24);
      feather.rotateZ(side * (-0.52 - f * 0.24));
      feather.rotateX(-0.14 + f * 0.08);
      feather.translate(
        baseX + side * (0.052 + f * 0.012),
        baseY + 0.055 - f * 0.032,
        baseZ - 0.015 + f * 0.008
      );
      clipGeoms.push(normalizeMerged(feather));
      feather.dispose();
    }
  }
  const mergedClips = mergeGeometries(clipGeoms, false);
  for (const g of clipGeoms) g.dispose();
  const hairClipsMesh = new THREE.Mesh(mergedClips, featherMat);
  hairGroup.add(hairClipsMesh);
}

/**
 * Builds Harry's Vinyl Chibi 3D Avatar strictly from docs/references/harry_ref.jpg:
 * - Warm peachy skin, joyful open smile, iconic black rounded-square eyeglasses
 * - Glossy jet-black soft tousled straight hair with wispy side-swept bangs
 * - Light-grey modernized Mandarin-collar Áo dài tunic (#b8bcc4) with diagonal chest closure,
 *   round brown wooden buttons, black crossbody strap + metal buckle + black hip pouch,
 *   dark charcoal trousers & clean casual sneakers.
 */
function applyHarryStyle(parts, meta) {
  const { torsoMat, outfitGroup, headPivot, hairGroup, leftArm, rightArm, leftLeg, rightLeg, headCenterY } = parts;

  const hairMat = new THREE.MeshStandardMaterial({
    color: meta.hairColor,
    roughness: 0.42,
    metalness: 0.06,
  });
  const tunicGreyMat = new THREE.MeshStandardMaterial({
    color: '#b8bcc4',
    roughness: 0.7,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const blackStrapMat = new THREE.MeshStandardMaterial({
    color: '#1e1f24',
    roughness: 0.55,
    metalness: 0.08,
  });
  const woodBtnMat = new THREE.MeshStandardMaterial({
    color: '#6b472b',
    roughness: 0.48,
    metalness: 0.12,
  });
  const glassesFrameMat = new THREE.MeshStandardMaterial({
    color: '#17171b',
    roughness: 0.26,
    metalness: 0.25,
  });

  // 1. Light-Grey Modernized Mandarin-Collar Tunic + Black Crossbody Strap Texture!
  const tunicTex = createTorsoGarmentTexture((ctx, w, h) => {
    ctx.fillStyle = '#bcc0c8';
    ctx.fillRect(0, 0, w, h);

    // Subtle woven linen texture variation
    ctx.strokeStyle = 'rgba(130, 136, 148, 0.18)';
    ctx.lineWidth = 2;
    for (let y = 12; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const cx = w * 0.5;
    // Standing Mandarin collar V-notch at center top
    ctx.fillStyle = '#a8adb6';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = '#f4d1bc'; // Skin V-notch peek
    ctx.beginPath();
    ctx.moveTo(cx - 12, 0);
    ctx.lineTo(cx + 12, 0);
    ctx.lineTo(cx, 28);
    ctx.closePath();
    ctx.fill();

    // Traditional Vietnamese modernized diagonal chest flap seam (from neck toward viewer-left/Harry-right chest!)
    ctx.strokeStyle = '#979ca6';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + 8, 22);
    ctx.quadraticCurveTo(cx - 48, 66, cx - 84, 138);
    ctx.lineTo(cx - 84, h);
    ctx.stroke();

    // Diagonal black crossbody strap with light contrast stitching right from harry_ref.jpg!
    ctx.save();
    ctx.strokeStyle = '#1d1e22';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(cx - 42, 0);
    ctx.lineTo(cx + 56, h);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(218, 222, 228, 0.45)';
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 50, 0);
    ctx.lineTo(cx + 48, h);
    ctx.moveTo(cx - 34, 0);
    ctx.lineTo(cx + 64, h);
    ctx.stroke();
    ctx.restore();
  });

  torsoMat.color.set('#ffffff');
  torsoMat.map = tunicTex;
  torsoMat.roughness = 0.68;
  torsoMat.needsUpdate = true;

  leftArm.sleeveMat.color.set('#bcc0c8');
  rightArm.sleeveMat.color.set('#bcc0c8');
  leftArm.sleeveMat.roughness = 0.68;
  rightArm.sleeveMat.roughness = 0.68;

  // 2. 3D Mandarin Stand Collar + 2 Small Wooden Diagonal Buttons + Crossbody Hip Bag
  const collarRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.132, 0.068, 20, 1, true, 0.22, Math.PI * 2 - 0.44),
    tunicGreyMat
  );
  collarRing.position.set(0, 0.495, 0);
  outfitGroup.add(collarRing);

  // Two signature round brown wooden buttons along the diagonal chest seam (harry_ref.jpg!)
  for (const [bx, by, bz] of [
    [-0.088, 0.37, 0.175],
    [-0.145, 0.25, 0.172],
  ]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), woodBtnMat);
    btn.scale.set(1.0, 1.0, 0.55);
    btn.position.set(bx, by, bz);
    outfitGroup.add(btn);
  }

  // Sleek black crossbody pouch resting casually on Harry's left hip
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.14), blackStrapMat);
  pouch.position.set(0.245, 0.06, -0.02);
  pouch.rotation.z = -0.08;
  outfitGroup.add(pouch);

  // Short modernized tunic hem flap over dark trousers
  const tunicHem = new THREE.Mesh(
    createOutwardSkirtGeometry(-0.14, 0.11, 0.265, 0.23, 24),
    tunicGreyMat
  );
  outfitGroup.add(tunicHem);

  // Dark charcoal trousers & crisp casual dark/white sneakers
  leftLeg.legMat.color.set('#2a2c33');
  rightLeg.legMat.color.set('#2a2c33');
  leftLeg.shoeMat.color.set('#26282e');
  rightLeg.shoeMat.color.set('#26282e');
  leftLeg.soleMat.color.set('#f4f1ea');
  rightLeg.soleMat.color.set('#f4f1ea');

  // 3. Sculpted 3D Iconic Black Rounded-Square Eyeglasses (harry_ref.jpg — merged into 1 draw call!)
  const glassGeoms = [];
  const lensZ = HEAD_RADIUS + 0.024;
  const lensY = headCenterY - 0.022;
  const buildFrameRim = (cx) => {
    const w = 0.155;
    const h = 0.118;
    const t = 0.018;
    const d = 0.018;
    const bars = [
      [w + t, t, d, cx, lensY + h * 0.5, lensZ],
      [w + t, t, d, cx, lensY - h * 0.5, lensZ],
      [t, h, d, cx - w * 0.5, lensY, lensZ],
      [t, h, d, cx + w * 0.5, lensY, lensZ],
    ];
    for (const [bw, bh, bd, bx, by, bz] of bars) {
      const b = new THREE.BoxGeometry(bw, bh, bd);
      b.translate(bx, by, bz);
      glassGeoms.push(normalizeMerged(b));
      b.dispose();
    }
  };
  buildFrameRim(-0.132);
  buildFrameRim(0.132);
  // Center nose bridge
  const bridge = new THREE.BoxGeometry(0.095, 0.018, 0.018);
  bridge.translate(0, lensY + 0.018, lensZ);
  glassGeoms.push(normalizeMerged(bridge));
  bridge.dispose();
  // Side temple arms back to ears
  for (const side of [-1, 1]) {
    const temple = new THREE.BoxGeometry(0.016, 0.018, 0.34);
    temple.rotateY(side * -0.45);
    temple.translate(side * 0.305, lensY + 0.012, lensZ - 0.16);
    glassGeoms.push(normalizeMerged(temple));
    temple.dispose();
  }
  const mergedGlasses = mergeGeometries(glassGeoms, false);
  for (const g of glassGeoms) g.dispose();
  const glassesMesh = new THREE.Mesh(mergedGlasses, glassesFrameMat);
  glassesMesh.name = 'harry_eyeglasses';
  headPivot.add(glassesMesh);

  // Subtle glossy clear lenses inside frames
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#e8f4ff',
    transparent: true,
    opacity: 0.14,
    roughness: 0.08,
    metalness: 0.2,
    depthWrite: false,
  });
  for (const cx of [-0.132, 0.132]) {
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.105), lensMat);
    lens.position.set(cx, lensY, lensZ - 0.002);
    headPivot.add(lens);
  }

  // 4. Glossy Jet-Black Soft Tousled Straight Hair + Wispy Side-Swept Bangs (harry_ref.jpg!)
  hairGroup.add(
    createFittedHairCap(hairMat, {
      radius: 0.434,
      tiltBack: 0.5,
      thetaLength: Math.PI * 0.56,
      scaleX: 1.045,
      scaleY: 0.96,
      scaleZ: 1.055,
      offsetY: 0.042,
      offsetZ: -0.02,
    })
  );

  // Soft feathery layered bangs sweeping across upper forehead above glasses
  const harryBangs = [
    [
      new THREE.Vector3(-0.18, 0.36, 0.20),
      new THREE.Vector3(-0.02, 0.28, 0.36),
      new THREE.Vector3(0.14, 0.19, 0.38),
    ],
    [
      new THREE.Vector3(-0.06, 0.38, 0.20),
      new THREE.Vector3(0.14, 0.30, 0.34),
      new THREE.Vector3(0.28, 0.18, 0.31),
    ],
    [
      new THREE.Vector3(-0.22, 0.34, 0.22),
      new THREE.Vector3(-0.28, 0.24, 0.33),
      new THREE.Vector3(-0.34, 0.12, 0.27),
    ],
    [
      new THREE.Vector3(0.08, 0.38, 0.18),
      new THREE.Vector3(0.27, 0.27, 0.27),
      new THREE.Vector3(0.38, 0.11, 0.20),
    ],
    // Subtle crown lift volume
    [
      new THREE.Vector3(-0.04, 0.41, 0.06),
      new THREE.Vector3(0.04, 0.42, 0.22),
      new THREE.Vector3(0.12, 0.34, 0.33),
    ],
  ];
  harryBangs.forEach((pts) => {
    hairGroup.add(
      createTaperedHairStrand(pts, {
        rootRadius: 0.064,
        midRadius: 0.072,
        tipRadius: 0.014,
        tubularSegments: 12,
        radialSegments: 8,
        flattenZ: 0.72,
        material: hairMat,
      })
    );
  });
}

export const FOUNDER_VISUAL_META = {
  gloria: {
    id: 'gloria',
    name: 'Sếp Bông',
    fullName: 'Gloria (Sếp Bông)',
    tagLabel: '👑 Sếp Bông • Gloria',
    role: 'CEO & Final Approver',
    accentColor: '#d88a96',
    skinColor: '#fce0d2',
    hairColor: '#181519',
    hairHighlight: '#322c38',
    faceStyle: {
      irisTop: '#241b1e',
      irisBottom: '#4e3940',
      browColor: '#261e22',
      browThickness: 5.8,
      lashStyle: 'winged',
      blushColor: 'rgba(246, 140, 156, 0.48)',
      lipColor: '#de7888',
      eyeScale: 1.04,
      mouthOffsetY: 0,
    },
  },
  harry: {
    id: 'harry',
    name: 'Anh chồng',
    fullName: 'Harry (Anh chồng)',
    tagLabel: '💙 Anh chồng • Harry',
    role: 'Co-Founder & Admin',
    accentColor: '#4f86c6',
    skinColor: '#f4d1bc',
    hairColor: '#17161a',
    hairHighlight: '#2c2b33',
    faceStyle: {
      irisTop: '#201a18',
      irisBottom: '#443731',
      browColor: '#1d1a1e',
      browThickness: 8.2,
      lashStyle: 'clean',
      blushColor: 'rgba(236, 134, 120, 0.28)',
      lipColor: '#bc6d64',
      eyeScale: 0.96,
      mouthOffsetY: 2,
    },
  },
};

/**
 * Creates the strictly separated Founder 3D Vinyl Chibi Avatars ('gloria' & 'harry').
 * Tagged ONLY with userData.founderId (never userData.characterId) so founders never mix into AI agent flows.
 */
export function createFounderAvatar(founderId) {
  const meta = FOUNDER_VISUAL_META[founderId];
  if (!meta) {
    throw new Error(`Unknown founderId: ${founderId}`);
  }

  const faceManager = new FaceTextureManager(founderId, meta.faceStyle);
  const parts = createChibiBase(meta, faceManager.texture);
  parts.rootGroup.name = `founder_${founderId}`;
  delete parts.rootGroup.userData.characterId;
  parts.rootGroup.userData.founderId = founderId;

  if (founderId === 'gloria') {
    applyGloriaStyle(parts, meta);
  } else {
    applyHarryStyle(parts, meta);
  }

  const coffeeProp = createCoffeeMugProp();
  parts.rightArm.handAnchor.add(coffeeProp);

  const tabletProp = founderId === 'gloria' ? createTabletProp() : null;
  if (tabletProp) {
    parts.rightArm.handAnchor.add(tabletProp);
  }

  // Tag meshes strictly with founderId (never characterId!)
  parts.rootGroup.traverse((obj) => {
    if (obj.isMesh) {
      delete obj.userData.characterId;
      obj.userData.founderId = founderId;
    }
  });

  const rig = new AgentRig({
    meta,
    parts,
    faceManager,
    coffeeProp,
    guitarProp: null,
    tabletProp,
  });

  if (founderId === 'gloria') {
    rig.setSittingMode(true);
    rig.setExpression('happy');
    rig.setGesture('shy_smile_hand');
  } else {
    rig.setExpression('happy');
    rig.setGesture('idle_talk');
  }

  return rig;
}
