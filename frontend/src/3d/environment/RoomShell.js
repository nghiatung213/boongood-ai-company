import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OFFICE_BOUNDS } from './OfficeLayout.js';
import { buildBoongoodWallSign } from './BoongoodSignBuilder.js';
import { buildCoupleGalleryFrame } from './CoupleGalleryFrame.js';
import { disposeObject3D } from '../utils/dispose.js';

function createWoodFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#cfa47b';
  ctx.fillRect(0, 0, 512, 512);

  // Warm honey-oak plank pattern
  const plankH = 32;
  const tones = ['#d2a87f', '#c79a70', '#d8b28a', '#c29368', '#cfa37a'];
  for (let row = 0; row < 512 / plankH; row += 1) {
    const y = row * plankH;
    const offset = (row % 2) * 128;
    for (let col = -1; col < 3; col += 1) {
      const x = col * 256 + offset;
      ctx.fillStyle = tones[(row * 3 + col + 4) % tones.length];
      ctx.fillRect(x, y, 254, plankH - 2);

      // Subtle wood grain lines
      ctx.strokeStyle = 'rgba(110, 72, 42, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 6; g < plankH - 4; g += 7) {
        ctx.beginPath();
        ctx.moveTo(x + 4, y + g);
        ctx.bezierCurveTo(x + 80, y + g + 2, x + 170, y + g - 2, x + 250, y + g);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(84, 52, 28, 0.24)';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 3.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBrickWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Warm mortar base
  ctx.fillStyle = '#c8b4a0';
  ctx.fillRect(0, 0, 256, 256);

  const brickColors = ['#a6523b', '#984733', '#b35c43', '#8c3f2d', '#a95840'];
  const bh = 24;
  const bw = 60;
  for (let row = 0; row < 12; row += 1) {
    const y = row * (bh + 4);
    const shift = (row % 2) * 32;
    for (let col = -1; col < 5; col += 1) {
      const x = col * (bw + 4) + shift;
      ctx.fillStyle = brickColors[(row * 5 + col + 7) % brickColors.length];
      ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = 'rgba(255, 232, 210, 0.08)';
      ctx.fillRect(x, y, bw, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 1.8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the architectural diorama shell:
 * - Warm oak plank floor + exterior diorama slab
 * - Left & Back-Left lavender walls (Monica's Apartment #20, pierced cleanly for NYC window)
 * - Back-Right exposed warm brick wall (Central Perk corner + 3D extruded Boongood × Friends sign)
 * - See-through framed NYC window with subtle Day sunbeam shaft revealing 3D Greenwich Village
 * - Warm wall sconces that glow softly in Evening Chill mode
 */
export function buildRoomShell() {
  const group = new THREE.Group();
  group.name = 'room_shell';

  const { width, depth, halfW, halfD, wallHeight } = OFFICE_BOUNDS;

  // 1. Thick cozy diorama base plinth + honey-oak wood floor
  const baseSlab = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.6, 0.36, depth + 0.6),
    new THREE.MeshStandardMaterial({ color: '#5c4132', roughness: 0.85 })
  );
  baseSlab.position.y = -0.19;
  baseSlab.receiveShadow = true;
  group.add(baseSlab);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({
      map: createWoodFloorTexture(),
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.0;
  floor.receiveShadow = true;
  group.add(floor);

  const monicaWallMat = new THREE.MeshStandardMaterial({
    color: '#9c86b5', // Iconic warm Monica lavender-purple!
    roughness: 0.86,
  });
  const brickWallMat = new THREE.MeshStandardMaterial({
    map: createBrickWallTexture(),
    roughness: 0.88,
  });
  const trimWhiteMat = new THREE.MeshStandardMaterial({
    color: '#f7f0e6',
    roughness: 0.65,
  });
  const woodTrimMat = new THREE.MeshStandardMaterial({
    color: '#6e4934',
    roughness: 0.68,
  });

  // 2. Back Wall Left Segment (Monica's Purple Apartment Zone: X = -8.2 to +2.0)
  // Pierced cleanly around the NYC Window opening (X: -1.375..+1.275, Y: 1.375..3.525)
  // and merged into ONE single static draw call so you can see real 3D Greenwich Village outside!
  const backLeftW = 10.2;
  const winCenterX = -0.05;
  const winCenterY = 2.45;
  const winW = 2.65;
  const winH = 2.15;
  const winMinX = winCenterX - winW * 0.5; // -1.375
  const winMaxX = winCenterX + winW * 0.5; // +1.275
  const winMinY = winCenterY - winH * 0.5; // 1.375
  const winMaxY = winCenterY + winH * 0.5; // 3.525
  const wallDepth = 0.24;

  const wallPieces = [];
  const pushWallPiece = (pw, ph, px, py) => {
    const g = new THREE.BoxGeometry(pw, ph, wallDepth);
    g.translate(px, py, -halfD);
    wallPieces.push(g);
  };
  // Left of window (-8.2 .. -1.375)
  const leftSegW = winMinX - -halfW;
  pushWallPiece(leftSegW, wallHeight, -halfW + leftSegW * 0.5, wallHeight * 0.5);
  // Right of window (+1.275 .. +2.0)
  const rightSegXEnd = -halfW + backLeftW;
  const rightSegW = rightSegXEnd - winMaxX;
  pushWallPiece(rightSegW, wallHeight, winMaxX + rightSegW * 0.5, wallHeight * 0.5);
  // Below window sill (0 .. 1.375)
  pushWallPiece(winW, winMinY, winCenterX, winMinY * 0.5);
  // Above window header (3.525 .. 4.5)
  const topSegH = wallHeight - winMaxY;
  pushWallPiece(winW, topSegH, winCenterX, winMaxY + topSegH * 0.5);

  const mergedBackLeftGeom = mergeGeometries(wallPieces, false);
  for (const g of wallPieces) g.dispose();
  const backLeftWall = new THREE.Mesh(mergedBackLeftGeom, monicaWallMat);
  backLeftWall.receiveShadow = true;
  group.add(backLeftWall);

  // Back Wall Right Segment (Central Perk Brick Café Zone: X = +2.0 to +8.2)
  const backRightW = width - backLeftW;
  const backRightWall = new THREE.Mesh(
    new THREE.BoxGeometry(backRightW, wallHeight, 0.24),
    brickWallMat
  );
  backRightWall.position.set(-halfW + backLeftW + backRightW / 2, wallHeight / 2, -halfD);
  backRightWall.receiveShadow = true;
  group.add(backRightWall);

  // Vertical wooden divider pilaster between Monica's apartment & Central Perk brick!
  const dividerPost = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, wallHeight + 0.06, 0.34),
    woodTrimMat
  );
  dividerPost.position.set(-halfW + backLeftW, wallHeight / 2, -halfD + 0.05);
  dividerPost.castShadow = true;
  group.add(dividerPost);

  // 3. Left Wall (Monica's Lavender + white wainscoting trim)
  const leftWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, wallHeight, depth),
    monicaWallMat
  );
  leftWall.position.set(-halfW, wallHeight / 2, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  // 4. Right Cutaway Low Half-Wall (Brick café waist-high wall so camera never gets blocked)
  const rightLowWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 1.05, depth),
    brickWallMat
  );
  rightLowWall.position.set(halfW, 0.525, 0);
  rightLowWall.receiveShadow = true;
  group.add(rightLowWall);

  const rightCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.09, depth + 0.1),
    woodTrimMat
  );
  rightCap.position.set(halfW, 1.08, 0);
  group.add(rightCap);

  // Crisp baseboards & crown molding on Left & Back walls
  const backBaseboard = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.2, 0.06),
    trimWhiteMat
  );
  backBaseboard.position.set(0, 0.1, -halfD + 0.13);
  group.add(backBaseboard);

  const leftBaseboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.2, depth),
    trimWhiteMat
  );
  leftBaseboard.position.set(-halfW + 0.13, 0.1, 0);
  group.add(leftBaseboard);

  const backCrown = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.1, 0.16, 0.14),
    trimWhiteMat
  );
  backCrown.position.set(0, wallHeight - 0.04, -halfD + 0.12);
  group.add(backCrown);

  // 5. Large Real See-Through NYC Framed Window on Back Wall (X = -0.05, Y = 2.45)
  const winGroup = new THREE.Group();
  winGroup.position.set(winCenterX, winCenterY, -halfD + 0.02);

  // Light low-cost translucent window glass pane (reveals 3D Greenwich Village street & sky behind!)
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: '#d9eeff',
    transparent: true,
    opacity: 0.15,
    roughness: 0.12,
    metalness: 0.15,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), windowGlassMat);
  winGroup.add(glassPane);

  // Warm diagonal afternoon sunbeam pouring onto the floor through the NYC window (Day mode only)
  const sunbeamCanvas = document.createElement('canvas');
  sunbeamCanvas.width = 128;
  sunbeamCanvas.height = 256;
  const sctx = sunbeamCanvas.getContext('2d');
  const sgrad = sctx.createLinearGradient(0, 0, 0, 256);
  sgrad.addColorStop(0, 'rgba(255, 232, 182, 0.28)');
  sgrad.addColorStop(0.55, 'rgba(255, 224, 168, 0.11)');
  sgrad.addColorStop(1, 'rgba(255, 220, 160, 0.0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 128, 256);
  const sunbeamTex = new THREE.CanvasTexture(sunbeamCanvas);
  sunbeamTex.colorSpace = THREE.SRGBColorSpace;
  const sunbeamMat = new THREE.MeshBasicMaterial({
    map: sunbeamTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const sunbeamMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 3.6), sunbeamMat);
  sunbeamMesh.position.set(0.32, -1.05, 1.48);
  sunbeamMesh.rotation.set(-Math.PI * 0.36, 0, -0.1);
  winGroup.add(sunbeamMesh);

  // Window mullions & sill (recessed deep enough to cover the 0.24m pierced wall opening cleanly)
  const frameBorders = [
    [2.88, 0.14, 0.32, 0, 1.1, 0.02],
    [2.98, 0.15, 0.38, 0, -1.12, 0.05],
    [0.14, 2.28, 0.32, -1.36, 0, 0.02],
    [0.14, 2.28, 0.32, 1.36, 0, 0.02],
    [0.07, 2.18, 0.09, 0, 0, 0.06],
    [2.68, 0.07, 0.09, 0, 0.08, 0.06],
  ];
  for (const [fw, fh, fd, fx, fy, fz] of frameBorders) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), trimWhiteMat);
    bar.position.set(fx, fy, fz);
    winGroup.add(bar);
  }

  // Cute potted herbs tucked cleanly onto far corners of Monica's window sill
  for (const px of [-1.19, 1.19]) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.072, 0.15, 12),
      new THREE.MeshStandardMaterial({ color: '#c46c47', roughness: 0.75 })
    );
    pot.position.set(px, -0.97, -0.02);
    winGroup.add(pot);
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.12, 0),
      new THREE.MeshStandardMaterial({ color: '#588c5c', roughness: 0.75 })
    );
    foliage.position.set(px, -0.84, -0.02);
    winGroup.add(foliage);
  }
  group.add(winGroup);

  // 5b. Cozy Built-In Cushioned Bay-Window Seat Bench for Gloria (Sếp Bông) directly under NYC window
  const windowBench = new THREE.Group();
  windowBench.name = 'gloria_windowsill_bench';
  windowBench.position.set(winCenterX, 0, -halfD + 0.52);

  // White paneled wooden bench cabinet base (height 1.14m, depth 0.84m)
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(2.86, 1.14, 0.84), trimWhiteMat);
  benchBase.position.y = 0.57;
  benchBase.castShadow = true;
  benchBase.receiveShadow = true;
  windowBench.add(benchBase);

  // Warm recessed cabinet paneling trim along front of bench
  const benchPanelMat = new THREE.MeshStandardMaterial({ color: '#eadfce', roughness: 0.72 });
  for (const px of [-0.88, 0, 0.88]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.76, 0.03), benchPanelMat);
    p.position.set(px, 0.56, 0.42);
    windowBench.add(p);
  }

  // Warm oak top lip sill board
  const benchLip = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.07, 0.92), woodTrimMat);
  benchLip.position.y = 1.16;
  benchLip.receiveShadow = true;
  windowBench.add(benchLip);

  // Plush warm cream-blush tufted window seat cushion (top surface at Y = 1.30)
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#f7ece1', roughness: 0.88 });
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.11, 0.78), cushionMat);
  seatCushion.position.set(0, 1.245, 0.01);
  seatCushion.receiveShadow = true;
  windowBench.add(seatCushion);

  // Two cute plump throw pillows resting neatly on the bench flanking Gloria (clear of window sill herbs!)
  const pillowSpecs = [
    { x: -0.84, rotZ: 0.24, rotY: 0.26, color: '#f2c6cc' }, // Soft rose-blush
    { x: 0.84, rotZ: -0.24, rotY: -0.26, color: '#eed79c' }, // Warm champagne gold
  ];
  for (const ps of pillowSpecs) {
    const pillow = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 12),
      new THREE.MeshStandardMaterial({ color: ps.color, roughness: 0.85 })
    );
    pillow.scale.set(0.98, 0.86, 0.48);
    pillow.position.set(ps.x, 1.42, -0.14);
    pillow.rotation.set(-0.2, ps.rotY, ps.rotZ);
    pillow.castShadow = true;
    windowBench.add(pillow);
  }
  group.add(windowBench);

  // 6a. Interactive 3D Couple Pixel Gallery Frame mounted right to the LEFT of the 3D Boongood Sign!
  const coupleGallery = buildCoupleGalleryFrame();
  coupleGallery.group.position.set(3.02, 3.04, -halfD + 0.16);
  group.add(coupleGallery.group);

  // 6b. Hero 3D "BOONGOOD × FRIENDS" Extruded SVG Signboard mounted prominently on Brick Wall
  const boongoodSign = buildBoongoodWallSign();
  boongoodSign.group.scale.setScalar(0.92);
  boongoodSign.group.position.set(5.72, 3.16, -halfD + 0.16);
  group.add(boongoodSign.group);

  // 7. Cozy Warm Wall Sconces (glow richly in Evening Chill mode!)
  const bulbMaterials = [];
  const eveningPointLights = [];
  const sconcePositions = [
    [-4.55, 2.85, -halfD + 0.2],
    [1.66, 2.95, -halfD + 0.2],
    [7.72, 2.85, -halfD + 0.2],
    [-halfW + 0.2, 2.85, -0.8],
  ];

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#c99c52',
    roughness: 0.35,
    metalness: 0.65,
  });

  sconcePositions.forEach(([sx, sy, sz], idx) => {
    const sconce = new THREE.Group();
    sconce.position.set(sx, sy, sz);
    if (idx === 3) sconce.rotation.y = Math.PI / 2;

    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14), brassMat);
    plate.rotation.x = Math.PI / 2;
    sconce.add(plate);

    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#ffedd2',
      emissive: '#ffaa44',
      emissiveIntensity: 0.18,
      roughness: 0.35,
    });
    bulbMaterials.push(shadeMat);

    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), shadeMat);
    shade.scale.set(1.0, 1.2, 0.85);
    shade.position.set(0, 0.06, 0.12);
    sconce.add(shade);

    group.add(sconce);

    // Add warm point lights on apartment & cafe walls for evening ambiance
    if (idx === 0 || idx === 1) {
      const pt = new THREE.PointLight('#ff9f43', 0, 12, 1.45);
      pt.position.set(sx, sy - 0.1, sz + 0.75);
      group.add(pt);
      eveningPointLights.push(pt);
    }
  });

  // Extra warm amber glow above Central Perk orange sofa in Evening Chill mode
  const loungeLampLight = new THREE.PointLight('#ffad52', 0, 10, 1.5);
  loungeLampLight.position.set(1.5, 2.7, -0.8);
  group.add(loungeLampLight);
  eveningPointLights.push(loungeLampLight);

  // 8. Decorative potted fiddle-leaf fig in back-left corner
  const cornerPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.24, 0.46, 16),
    new THREE.MeshStandardMaterial({ color: '#d8c3ab', roughness: 0.75 })
  );
  cornerPot.position.set(-7.55, 0.23, -5.3);
  cornerPot.castShadow = true;
  group.add(cornerPot);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.055, 1.05, 10),
    woodTrimMat
  );
  trunk.position.set(-7.55, 0.82, -5.3);
  group.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: '#457a4e', roughness: 0.7 });
  for (const [lx, ly, lz, lr] of [
    [-7.55, 1.48, -5.3, 0.36],
    [-7.32, 1.28, -5.12, 0.28],
    [-7.74, 1.32, -5.18, 0.26],
  ]) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(lr, 1), leafMat);
    leaf.position.set(lx, ly, lz);
    leaf.castShadow = true;
    group.add(leaf);
  }

  return {
    group,
    boongoodSign,
    coupleGallery,
    setLightingMode(mode) {
      const isEvening = mode === 'evening';
      windowGlassMat.color.set(isEvening ? '#394675' : '#d9eeff');
      windowGlassMat.opacity = isEvening ? 0.18 : 0.15;
      sunbeamMesh.visible = !isEvening;

      boongoodSign.setLightingMode(mode);
      coupleGallery.setLightingMode(mode);

      for (const bm of bulbMaterials) {
        bm.emissiveIntensity = isEvening ? 1.55 : 0.18;
      }
      for (const pt of eveningPointLights) {
        pt.intensity = isEvening ? 3.2 : 0;
      }
    },
    dispose() {
      boongoodSign.dispose();
      coupleGallery.dispose();
      disposeObject3D(group);
    },
  };
}
