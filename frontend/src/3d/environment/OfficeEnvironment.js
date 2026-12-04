import * as THREE from 'three';
import { buildRoomShell } from './RoomShell.js';
import { buildSharedZones } from './SharedZonesBuilder.js';
import { buildWorkDesks } from './WorkDesksBuilder.js';
import { buildNycBackdrop } from './NycBackdropBuilder.js';
import { ALL_ZONE_IDS, CEO_APPROVAL_SPOT, ZONE_DEFINITIONS } from './OfficeLayout.js';
import { disposeObject3D } from '../utils/dispose.js';

/**
 * Unified 12-zone "Central Perk × Monica's Apartment" 3D Office Environment
 * framed inside a Stylized Low-Poly Greenwich Village / New York City exterior.
 * Supports Day / Evening Chill lighting transitions, animated props (Chick & Duck, Secret Closet),
 * CEO amber approval beacon, 3D Boongood × Friends SVG sign, and full raycast picking across all 12 zone_ids.
 */
export class OfficeEnvironment {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'boongood_office_environment';

    this.roomShell = buildRoomShell();
    this.sharedZones = buildSharedZones();
    this.workDesks = buildWorkDesks();
    this.nycBackdrop = buildNycBackdrop();
    this.boongoodSign = this.roomShell.boongoodSign;
    this.coupleGallery = this.roomShell.coupleGallery;

    this.group.add(this.nycBackdrop.group);
    this.group.add(this.roomShell.group);
    this.group.add(this.sharedZones.group);
    this.group.add(this.workDesks.group);

    // Subtle ground highlight ring shown when user hovers/selects a zone
    this.zoneHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.82, 32),
      new THREE.MeshBasicMaterial({
        color: '#d66236',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.zoneHighlightRing.rotation.x = -Math.PI / 2;
    this.zoneHighlightRing.position.y = 0.025;
    this.zoneHighlightRing.visible = false;
    this.group.add(this.zoneHighlightRing);

    // Warm Amber-Gold CEO Approval Counter Beacon (glows only when an autonomous task waits for CEO review)
    this.approvalBeacon = new THREE.Group();
    this.approvalBeacon.position.set(
      CEO_APPROVAL_SPOT.position[0],
      0.022,
      CEO_APPROVAL_SPOT.position[2]
    );
    this._approvalOuterMat = new THREE.MeshBasicMaterial({
      color: '#f5b038',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 36), this._approvalOuterMat);
    outerRing.rotation.x = -Math.PI / 2;
    this.approvalBeacon.add(outerRing);

    this._approvalFillMat = new THREE.MeshBasicMaterial({
      color: '#ffcf6b',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32), this._approvalFillMat);
    innerDisc.rotation.x = -Math.PI / 2;
    this.approvalBeacon.add(innerDisc);

    this._approvalLight = new THREE.PointLight('#ffbb44', 0, 5.2, 1.8);
    this._approvalLight.position.set(0, 1.35, 0);
    this.approvalBeacon.add(this._approvalLight);
    this.approvalBeacon.visible = false;
    this.group.add(this.approvalBeacon);

    this._elapsed = 0;
  }

  setVisible(visible) {
    this.group.visible = Boolean(visible);
    this.nycBackdrop.setVisible(Boolean(visible));
  }

  setLightingMode(mode) {
    this.roomShell.setLightingMode(mode);
    this.sharedZones.setLightingMode?.(mode);
    this.workDesks.setLightingMode(mode);
    this.nycBackdrop.setLightingMode(mode);
  }

  dispose() {
    this.roomShell.dispose?.();
    this.nycBackdrop.dispose?.();
    disposeObject3D(this.group);
  }

  setApprovalBeaconActive(active) {
    this.approvalBeacon.visible = Boolean(active);
    this._approvalLight.intensity = active ? 2.1 : 0;
  }

  getAllZoneIds() {
    return ALL_ZONE_IDS;
  }

  getZoneDefinition(zoneId) {
    return ZONE_DEFINITIONS[zoneId] || null;
  }

  highlightZone(zoneId) {
    const def = ZONE_DEFINITIONS[zoneId];
    if (!def) {
      this.zoneHighlightRing.visible = false;
      return;
    }
    this.zoneHighlightRing.position.set(def.position[0], 0.025, def.position[2]);
    this.zoneHighlightRing.visible = true;
  }

  triggerZoneEffect(zoneId) {
    if (zoneId === 'monica_secret_closet') {
      this.sharedZones.triggerClosetRattle();
    }
  }

  getRaycastTargets() {
    return [this.sharedZones.group, this.workDesks.group];
  }

  getLogoRaycastTargets() {
    const targets = [];
    if (this.boongoodSign?.group) targets.push(this.boongoodSign.group);
    if (this.sharedZones?.leftWallLogo?.group) targets.push(this.sharedZones.leftWallLogo.group);
    return targets;
  }

  update(dt) {
    if (!this.group.visible) return;
    const safeDt = Math.min(dt, 0.08);
    this._elapsed += safeDt;
    this.sharedZones.update(safeDt, this._elapsed);

    if (this.zoneHighlightRing.visible) {
      const pulse = 1 + Math.sin(this._elapsed * 5.0) * 0.06;
      this.zoneHighlightRing.scale.set(pulse, pulse, 1);
    }

    if (this.approvalBeacon.visible) {
      const p = 0.5 + 0.5 * Math.sin(this._elapsed * 4.2);
      const scale = 0.98 + p * 0.12;
      this.approvalBeacon.scale.set(scale, 1, scale);
      this._approvalOuterMat.opacity = 0.56 + p * 0.34;
      this._approvalFillMat.opacity = 0.16 + p * 0.16;
      this._approvalLight.intensity = 1.6 + p * 1.1;
    }
  }
}
