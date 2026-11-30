import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Generates a warm atmospheric studio vignette gradient CanvasTexture so the 3D diorama
 * floats in rich cozy depth instead of a stark white void.
 */
function createAtmosphereBackdrop(mode) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Vertical base atmosphere gradient
  const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === 'evening') {
    vGrad.addColorStop(0, '#13101d');
    vGrad.addColorStop(0.48, '#231b2e');
    vGrad.addColorStop(1, '#1a131c');
  } else {
    vGrad.addColorStop(0, '#a38268');
    vGrad.addColorStop(0.5, '#c7a483');
    vGrad.addColorStop(1, '#8c694f');
  }
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Warm central radial studio glow behind the Central Perk diorama
  const rGrad = ctx.createRadialGradient(256, 232, 24, 256, 256, 330);
  if (mode === 'evening') {
    rGrad.addColorStop(0, 'rgba(130, 82, 68, 0.34)');
    rGrad.addColorStop(0.55, 'rgba(54, 38, 66, 0.16)');
    rGrad.addColorStop(1, 'rgba(10, 8, 16, 0.42)');
  } else {
    rGrad.addColorStop(0, 'rgba(247, 224, 193, 0.46)');
    rGrad.addColorStop(0.6, 'rgba(196, 152, 114, 0.12)');
    rGrad.addColorStop(1, 'rgba(72, 48, 34, 0.38)');
  }
  ctx.fillStyle = rGrad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Core Three.js SceneManager with warm 3-point vinyl-figure lighting,
 * atmospheric Day / Evening Chill gradient backdrops, adaptive landscape FOV,
 * smooth side-drawer view offset, and 60fps mobile pixelRatio cap.
 */
export class SceneManager {
  constructor(container) {
    this.container = container;
    this.lightingMode = 'day'; // 'day' | 'evening'

    this.scene = new THREE.Scene();
    this._bgTextures = {
      day: createAtmosphereBackdrop('day'),
      evening: createAtmosphereBackdrop('evening'),
    };
    this.scene.background = this._bgTextures.day;
    this._fogs = {
      day: new THREE.FogExp2('#e4cdb6', 0.0145),
      evening: new THREE.FogExp2('#1c162e', 0.0175),
    };
    this.scene.fog = this._fogs.day;
    this._studioActive = false;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    this.camera = new THREE.PerspectiveCamera(this._computeAdaptiveFov(aspect), aspect, 0.1, 140);
    this.camera.position.set(0, 2.35, 7.6);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.minDistance = 1.45;
    this.controls.maxDistance = 24;
    this.controls.target.set(0, 0.95, 0);

    // Smooth camera glide & drawer-aware optical offset state
    this._camGoalPos = null;
    this._camGoalTarget = null;
    this._targetShiftX = 0; // Normalized optical horizontal shift (positive shifts scene left!)
    this._currentShiftX = 0;
    this._targetShiftY = 0; // Normalized optical vertical shift (positive shifts scene up!)
    this._currentShiftY = 0;

    this._setupThreePointLights();
    this._setupStudioStage();

    this._onResizeBound = () => this.resize();
    window.addEventListener('resize', this._onResizeBound);
  }

  _computeAdaptiveFov(aspect) {
    // Tighter, immersive architectural FOV on wide landscape phones (e.g. 956x440, aspect ~2.17)
    // so the 3D office fills ~85-90% of the screen cleanly without excess margin.
    if (aspect >= 1.95) return 31;
    if (aspect >= 1.4) return 34;
    if (aspect >= 1.0) return 37;
    return 43; // Portrait mobile
  }

  _setupThreePointLights() {
    // 1. Warm Hemisphere ambient (cream sky + warm wood bounce)
    this.hemiLight = new THREE.HemisphereLight('#fff7eb', '#d7bba0', 1.15);
    this.scene.add(this.hemiLight);

    // 2. Key directional sunlight from upper front-right (tightened frustum for crisp mobile shadows)
    this.keyLight = new THREE.DirectionalLight('#fff2df', 1.55);
    this.keyLight.position.set(6.5, 11.5, 8.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.radius = 2;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 28;
    const d = 10.2;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    // 3. Soft fill light from front-left to keep chibi faces evenly readable
    this.fillLight = new THREE.DirectionalLight('#f2e6ff', 0.55);
    this.fillLight.position.set(-6.0, 4.0, 5.5);
    this.scene.add(this.fillLight);

    // 4. Warm golden rim light from behind to pop hair & shoulders cleanly
    this.rimLight = new THREE.DirectionalLight('#ffd7a6', 0.65);
    this.rimLight.position.set(0.5, 5.0, -7.0);
    this.scene.add(this.rimLight);

    // 5. Cozy evening accent point light (boosted in evening mode)
    this.warmLampLight = new THREE.PointLight('#ffaa55', 0.0, 14, 1.4);
    this.warmLampLight.position.set(0, 3.2, 2.5);
    this.scene.add(this.warmLampLight);
  }

  /**
   * Warm vinyl studio backdrop stage used in Studio Inspect Mode.
   */
  _setupStudioStage() {
    this.studioStage = new THREE.Group();
    this.studioStage.name = 'studio_stage';

    const floorMat = new THREE.MeshStandardMaterial({
      color: '#ebd9c5',
      roughness: 0.82,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.8, 0.14, 48), floorMat);
    floor.position.y = -0.07;
    floor.receiveShadow = true;
    this.studioStage.add(floor);

    // Subtle decorative flat oval cream rug under the 6-character lineup
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 0.014, 40),
      new THREE.MeshStandardMaterial({ color: '#f7eee2', roughness: 0.92 })
    );
    rug.scale.set(4.6, 1, 1.45);
    rug.position.set(0, 0.004, 0);
    rug.receiveShadow = true;
    this.studioStage.add(rug);

    // Subtle soft curved backdrop arch reminiscent of Monica's warm lavender + cream trim
    const backdropMat = new THREE.MeshStandardMaterial({
      color: '#dfd3e6',
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const backdrop = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 4.6, 40, 1, true, Math.PI * 0.72, Math.PI * 0.56),
      backdropMat
    );
    backdrop.position.set(0, 2.25, 1.8);
    this.studioStage.add(backdrop);

    this.scene.add(this.studioStage);
  }

  setStudioStageVisible(visible) {
    this._studioActive = Boolean(visible);
    if (this.studioStage) {
      this.studioStage.visible = this._studioActive;
    }
    this.scene.fog = this._studioActive ? null : this._fogs[this.lightingMode];
  }

  setLightingMode(mode) {
    this.lightingMode = mode === 'evening' ? 'evening' : 'day';
    document.body.dataset.theme = this.lightingMode;
    this.scene.fog = this._studioActive ? null : this._fogs[this.lightingMode];

    if (this.lightingMode === 'evening') {
      this.scene.background = this._bgTextures.evening;
      this.hemiLight.color.set('#b89fd6');
      this.hemiLight.groundColor.set('#4c3227');
      this.hemiLight.intensity = 0.72;
      this.keyLight.color.set('#ffc994');
      this.keyLight.intensity = 0.95;
      this.fillLight.color.set('#9bb4e0');
      this.fillLight.intensity = 0.4;
      this.rimLight.color.set('#ffae5c');
      this.rimLight.intensity = 1.05;
      this.warmLampLight.intensity = 2.4;
      this.renderer.toneMappingExposure = 1.02;
    } else {
      this.scene.background = this._bgTextures.day;
      this.hemiLight.color.set('#fff7eb');
      this.hemiLight.groundColor.set('#d7bba0');
      this.hemiLight.intensity = 1.15;
      this.keyLight.color.set('#fff2df');
      this.keyLight.intensity = 1.55;
      this.fillLight.color.set('#f2e6ff');
      this.fillLight.intensity = 0.55;
      this.rimLight.color.set('#ffd7a6');
      this.rimLight.intensity = 0.65;
      this.warmLampLight.intensity = 0.0;
      this.renderer.toneMappingExposure = 1.06;
    }
  }

  /**
   * Smoothly offsets optical projection center when Side Drawer (landscape) or Bottom Sheet (portrait)
   * is open, keeping the focused 3D character framed right in the unobstructed viewport zone.
   */
  setCameraViewShift(shiftX = 0, shiftY = 0) {
    this._targetShiftX = shiftX;
    this._targetShiftY = shiftY;
  }

  _applyViewOffset() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (Math.abs(this._currentShiftX) < 0.001 && Math.abs(this._currentShiftY) < 0.001) {
      if (this.camera.view) {
        this.camera.clearViewOffset();
      }
      return;
    }
    this.camera.setViewOffset(
      width,
      height,
      this._currentShiftX * width,
      this._currentShiftY * height,
      width,
      height
    );
  }

  focusCamera(position, target, instant = false) {
    const posVec = position instanceof THREE.Vector3
      ? position.clone()
      : new THREE.Vector3(position.x, position.y, position.z);
    const tgtVec = target instanceof THREE.Vector3
      ? target.clone()
      : new THREE.Vector3(target.x, target.y, target.z);

    if (instant) {
      this.camera.position.copy(posVec);
      this.controls.target.copy(tgtVec);
      this._camGoalPos = null;
      this._camGoalTarget = null;
      this.controls.update();
    } else {
      this._camGoalPos = posVec;
      this._camGoalTarget = tgtVec;
    }
  }

  cancelCameraGlide() {
    this._camGoalPos = null;
    this._camGoalTarget = null;
  }

  resize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);
    this.camera.fov = this._computeAdaptiveFov(aspect);
    this.camera.aspect = aspect;
    this._applyViewOffset();
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.08);
    if (this._camGoalPos && this._camGoalTarget) {
      const alpha = 1 - Math.exp(-6.5 * safeDt);
      this.camera.position.lerp(this._camGoalPos, alpha);
      this.controls.target.lerp(this._camGoalTarget, alpha);
      if (
        this.camera.position.distanceTo(this._camGoalPos) < 0.015 &&
        this.controls.target.distanceTo(this._camGoalTarget) < 0.015
      ) {
        this._camGoalPos = null;
        this._camGoalTarget = null;
      }
    }

    // Smooth optical shift interpolation for Side Drawer / Bottom Sheet
    const shiftAlpha = 1 - Math.exp(-8.0 * safeDt);
    const prevX = this._currentShiftX;
    const prevY = this._currentShiftY;
    this._currentShiftX += (this._targetShiftX - this._currentShiftX) * shiftAlpha;
    this._currentShiftY += (this._targetShiftY - this._currentShiftY) * shiftAlpha;
    if (Math.abs(this._currentShiftX - prevX) > 0.0002 || Math.abs(this._currentShiftY - prevY) > 0.0002) {
      this._applyViewOffset();
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Returns current frame render statistics & GPU memory counters (read after render()).
   */
  getRenderStats() {
    const { render, memory, programs } = this.renderer.info;
    return {
      calls: render.calls,
      triangles: render.triangles,
      lines: render.lines,
      points: render.points,
      geometries: memory.geometries,
      textures: memory.textures,
      programs: programs ? programs.length : 0,
      pixelRatio: this.renderer.getPixelRatio(),
    };
  }

  dispose() {
    window.removeEventListener('resize', this._onResizeBound);
    this.renderer.setAnimationLoop(null);
    this.controls.dispose();
    this._bgTextures?.day?.dispose();
    this._bgTextures?.evening?.dispose();
    this.renderer.dispose();
  }
}
