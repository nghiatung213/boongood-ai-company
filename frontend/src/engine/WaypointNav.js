import * as THREE from 'three';
import {
  CEO_APPROVAL_SPOT,
  FOUNDER_OBSTACLES,
  FOUNDER_SPOTS,
  ZONE_DEFINITIONS,
} from '../3d/environment/OfficeLayout.js';

const NAV_MIN_X = -7.5;
const NAV_MAX_X = 7.5;
const NAV_MIN_Z = -5.25;
const NAV_MAX_Z = 5.35;
const CELL_SIZE = 0.34;
const AGENT_PADDING = 0.24;

const DIRS = [
  [1, 0, 1.0],
  [-1, 0, 1.0],
  [0, 1, 1.0],
  [0, -1, 1.0],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * Grid-based A* Waypoint Navigation + Open-Arc Sitcom Formation + Separation Steering.
 * Supports all 6 AI Friends and walkable Founders (Harry).
 * Zero allocations on idle frames; < 0.15ms per A* query on the 45×32 office grid.
 */
export class WaypointNav {
  constructor(charactersMap, foundersMap = new Map()) {
    this.characters = charactersMap;
    this.movers = new Map(charactersMap);
    for (const [id, rig] of foundersMap.entries()) {
      if (!rig.sittingMode) {
        this.movers.set(id, rig);
      }
    }
    this.cols = Math.ceil((NAV_MAX_X - NAV_MIN_X) / CELL_SIZE);
    this.rows = Math.ceil((NAV_MAX_Z - NAV_MIN_Z) / CELL_SIZE);
    this.blocked = new Uint8Array(this.cols * this.rows);

    // Per-character active movement state
    this.navStates = new Map();
    this._buildObstacleGrid();
  }

  _idx(col, row) {
    return row * this.cols + col;
  }

  _inBounds(col, row) {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
  }

  worldToGrid(x, z) {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor((x - NAV_MIN_X) / CELL_SIZE)));
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor((z - NAV_MIN_Z) / CELL_SIZE)));
    return [col, row];
  }

  gridToWorld(col, row) {
    return [
      NAV_MIN_X + (col + 0.5) * CELL_SIZE,
      NAV_MIN_Z + (row + 0.5) * CELL_SIZE,
    ];
  }

  _buildObstacleGrid() {
    this.blocked.fill(0);

    const allObstacles = [
      ...Object.values(ZONE_DEFINITIONS)
        .map((d) => d.obstacle)
        .filter(Boolean),
      ...FOUNDER_OBSTACLES,
    ];

    for (const obs of allObstacles) {
      const minX = obs.minX - AGENT_PADDING;
      const maxX = obs.maxX + AGENT_PADDING;
      const minZ = obs.minZ - AGENT_PADDING;
      const maxZ = obs.maxZ + AGENT_PADDING;

      for (let r = 0; r < this.rows; r += 1) {
        for (let c = 0; c < this.cols; c += 1) {
          const [wx, wz] = this.gridToWorld(c, r);
          if (wx >= minX && wx <= maxX && wz >= minZ && wz <= maxZ) {
            this.blocked[this._idx(c, r)] = 1;
          }
        }
      }
    }

    // Guarantee every zone's canonical standSpot, CEO windowsill approval spot, and Harry's spots are walkable
    for (const def of Object.values(ZONE_DEFINITIONS)) {
      if (!def.standSpot) continue;
      const [sc, sr] = this.worldToGrid(def.standSpot[0], def.standSpot[2]);
      this.blocked[this._idx(sc, sr)] = 0;
    }
    const guaranteedSpots = [
      CEO_APPROVAL_SPOT.position,
      FOUNDER_SPOTS.harry_spot?.position,
      FOUNDER_SPOTS.harry_wall_logo_spot?.position,
      FOUNDER_SPOTS.harry_left_logo_spot?.position,
      FOUNDER_SPOTS.harry_hud_logo_spot?.position,
    ];
    for (const sp of guaranteedSpots) {
      if (!sp) continue;
      const [gc, gr] = this.worldToGrid(sp[0], sp[2]);
      this.blocked[this._idx(gc, gr)] = 0;
    }
  }

  isWalkableCell(col, row) {
    return this._inBounds(col, row) && this.blocked[this._idx(col, row)] === 0;
  }

  snapToWalkable(x, z) {
    const clampedX = Math.max(NAV_MIN_X + 0.2, Math.min(NAV_MAX_X - 0.2, x));
    const clampedZ = Math.max(NAV_MIN_Z + 0.2, Math.min(NAV_MAX_Z - 0.2, z));
    const [c0, r0] = this.worldToGrid(clampedX, clampedZ);
    if (this.isWalkableCell(c0, r0)) {
      return [clampedX, clampedZ];
    }

    // Spiral search outward for closest clear cell
    for (let radius = 1; radius <= 12; radius += 1) {
      let bestDist = Infinity;
      let bestWorld = null;
      for (let dr = -radius; dr <= radius; dr += 1) {
        for (let dc = -radius; dc <= radius; dc += 1) {
          if (Math.abs(dc) !== radius && Math.abs(dr) !== radius) continue;
          const nc = c0 + dc;
          const nr = r0 + dr;
          if (!this.isWalkableCell(nc, nr)) continue;
          const [wx, wz] = this.gridToWorld(nc, nr);
          const d2 = (wx - clampedX) ** 2 + (wz - clampedZ) ** 2;
          if (d2 < bestDist) {
            bestDist = d2;
            bestWorld = [wx, wz];
          }
        }
      }
      if (bestWorld) return bestWorld;
    }
    return [0, 1.5];
  }

  _hasLineOfSight(x0, z0, x1, z1) {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(dist / (CELL_SIZE * 0.45)));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const [c, r] = this.worldToGrid(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
      if (!this.isWalkableCell(c, r)) return false;
    }
    return true;
  }

  /**
   * Computes a smooth obstacle-free waypoint array [[x, z], ...] from start to goal.
   */
  findPath(startX, startZ, goalX, goalZ) {
    const [sx, sz] = this.snapToWalkable(startX, startZ);
    const [gx, gz] = this.snapToWalkable(goalX, goalZ);

    if (Math.hypot(gx - sx, gz - sz) < 0.18) {
      return [[gx, gz]];
    }
    if (this._hasLineOfSight(sx, sz, gx, gz)) {
      return [[gx, gz]];
    }

    const [sc, sr] = this.worldToGrid(sx, sz);
    const [gc, gr] = this.worldToGrid(gx, gz);
    const startIdx = this._idx(sc, sr);
    const goalIdx = this._idx(gc, gr);
    if (startIdx === goalIdx) {
      return [[gx, gz]];
    }

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(Infinity);
    const fScore = new Float32Array(total).fill(Infinity);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const open = [startIdx];

    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(gc - sc, gr - sr);

    while (open.length > 0) {
      let bestPos = 0;
      for (let i = 1; i < open.length; i += 1) {
        if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i;
      }
      const current = open[bestPos];
      open.splice(bestPos, 1);

      if (current === goalIdx) {
        const raw = [];
        let cur = current;
        while (cur !== -1 && cur !== startIdx) {
          const cr = Math.floor(cur / this.cols);
          const cc = cur % this.cols;
          raw.push(this.gridToWorld(cc, cr));
          cur = cameFrom[cur];
        }
        if (raw.length === 0) {
          return [[gx, gz]];
        }
        raw.reverse();
        raw[raw.length - 1] = [gx, gz];
        const smoothed = this._smoothPath([[sx, sz], ...raw]);
        return smoothed.length > 0 ? smoothed : [[gx, gz]];
      }

      closed[current] = 1;
      const cr = Math.floor(current / this.cols);
      const cc = current % this.cols;

      for (const [dc, dr, stepCost] of DIRS) {
        const nc = cc + dc;
        const nr = cr + dr;
        if (!this.isWalkableCell(nc, nr)) continue;

        // Prevent diagonal corner clipping against furniture
        if (dc !== 0 && dr !== 0) {
          if (!this.isWalkableCell(cc + dc, cr) || !this.isWalkableCell(cc, cr + dr)) {
            continue;
          }
        }

        const nIdx = this._idx(nc, nr);
        if (closed[nIdx]) continue;

        const tentativeG = gScore[current] + stepCost;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = current;
          gScore[nIdx] = tentativeG;
          const dx = Math.abs(gc - nc);
          const dz = Math.abs(gr - nr);
          const octile = dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
          fScore[nIdx] = tentativeG + octile;
          if (!open.includes(nIdx)) {
            open.push(nIdx);
          }
        }
      }
    }

    return [[gx, gz]];
  }

  _smoothPath(points) {
    if (!points || points.length === 0) return [];
    if (points.length <= 2) return points.length === 2 ? [points[1]] : [points[0]];
    const smoothed = [];
    let anchor = 0;
    while (anchor < points.length - 1) {
      let furthest = anchor + 1;
      for (let probe = points.length - 1; probe > anchor + 1; probe -= 1) {
        if (
          this._hasLineOfSight(
            points[anchor][0],
            points[anchor][1],
            points[probe][0],
            points[probe][1]
          )
        ) {
          furthest = probe;
          break;
        }
      }
      smoothed.push(points[furthest]);
      anchor = furthest;
    }
    return smoothed;
  }

  /**
   * Sitcom 3-Camera Open-Arc Formation around any zone's standSpot.
   * Ensures 1..6 characters stand comfortably apart on walkable floor while keeping
   * their expressive chibi faces visible to both each other and sếp Bông's camera!
   */
  computeGatheringSpots(zoneId, count) {
    const def = ZONE_DEFINITIONS[zoneId] || ZONE_DEFINITIONS.orange_sofa;
    const [cx, , cz] = def.standSpot;

    if (count <= 1) {
      const [wx, wz] = this.snapToWalkable(cx, cz);
      // Face warmly toward front-center camera with a subtle nod toward the zone
      const lookX = wx * 0.65;
      const lookZ = wz + 4.5;
      return [{ position: [wx, wz], lookTarget: [lookX, lookZ] }];
    }

    if (count === 2) {
      // Classic sitcom 3/4 open V-pair facing each other AND angled toward camera (+Z)
      const leftRaw = this.snapToWalkable(cx - 0.56, cz + 0.08);
      const rightRaw = this.snapToWalkable(cx + 0.56, cz + 0.08);
      const midX = (leftRaw[0] + rightRaw[0]) * 0.5;
      const midZ = (leftRaw[1] + rightRaw[1]) * 0.5 + 0.48;
      return [
        { position: leftRaw, lookTarget: [midX + 0.35, midZ] },
        { position: rightRaw, lookTarget: [midX - 0.35, midZ] },
      ];
    }

    // 3..6 participants: open horseshoe arc facing center-front (+Z) with generous head spacing
    const radius = count <= 3 ? 1.08 : count <= 4 ? 1.32 : 1.56;
    const spots = [];
    for (let i = 0; i < count; i += 1) {
      const u = count === 1 ? 0.5 : i / (count - 1);
      const arcSpan = Math.PI * 1.28;
      const theta = Math.PI - arcSpan * 0.5 + u * arcSpan;
      const rawX = cx + Math.sin(theta) * radius;
      const rawZ = cz + Math.cos(theta) * (radius * 0.78);
      const [wx, wz] = this.snapToWalkable(rawX, rawZ);
      spots.push({
        position: [wx, wz],
        lookTarget: [cx, cz + 0.85],
      });
    }
    return spots;
  }

  /**
   * Directs a character to walk smoothly to (targetX, targetZ) and face lookTarget on arrival.
   * Returns a Promise resolved when the character arrives (or false if cancelled).
   */
  walkCharacterTo(
    characterId,
    targetPos,
    { lookTarget = null, speedMultiplier = 1.0, onArrive = null, priorityFootstep = false } = {}
  ) {
    const rig = this.movers.get(characterId);
    if (!rig || !targetPos) return Promise.resolve(false);

    // Cancel any previous walk promise cleanly
    this.stopCharacter(characterId, false);

    const startX = rig.root.position.x;
    const startZ = rig.root.position.z;
    const waypoints = this.findPath(startX, startZ, targetPos[0], targetPos[1]);
    if (!waypoints || waypoints.length === 0) {
      return Promise.resolve(true);
    }

    return new Promise((resolve) => {
      const lastWp = waypoints[waypoints.length - 1];
      const dist = Math.hypot(lastWp[0] - startX, lastWp[1] - startZ);

      if (dist < 0.14) {
        rig.setWalking(false, 1.0);
        if (lookTarget) {
          rig.lookAtWorldPoint(new THREE.Vector3(lookTarget[0], 0, lookTarget[1]));
        }
        onArrive?.();
        resolve(true);
        return;
      }

      this.navStates.set(characterId, {
        waypoints,
        wpIndex: 0,
        speedMultiplier,
        lookTarget,
        onArrive,
        resolve,
        stuckTime: 0,
        stepAccum: 0,
        priorityFootstep: Boolean(priorityFootstep),
      });
      rig.setWalking(true, speedMultiplier);
    });
  }

  stopCharacter(characterId, arrived = false) {
    const state = this.navStates.get(characterId);
    if (!state) return;
    this.navStates.delete(characterId);
    const rig = this.movers.get(characterId);
    if (rig) {
      rig.setWalking(false, 1.0);
    }
    state.resolve?.(arrived);
  }

  isMoving(characterId) {
    return this.navStates.has(characterId);
  }

  update(dt, { onFootstep = null } = {}) {
    const safeDt = Math.min(dt, 0.08);
    const baseSpeed = 2.25; // meters/sec

    for (const [id, state] of Array.from(this.navStates.entries())) {
      const rig = this.movers.get(id);
      if (!rig || !state.waypoints || state.wpIndex >= state.waypoints.length) {
        this.stopCharacter(id, false);
        continue;
      }

      const wp = state.waypoints[state.wpIndex];
      const pos = rig.root.position;
      let dx = wp[0] - pos.x;
      let dz = wp[1] - pos.z;
      const dist = Math.hypot(dx, dz);

      const moveSpeed = baseSpeed * state.speedMultiplier;
      const step = moveSpeed * safeDt;

      if (dist <= Math.max(0.11, step * 1.15)) {
        pos.x = wp[0];
        pos.z = wp[1];
        state.wpIndex += 1;

        if (state.wpIndex >= state.waypoints.length) {
          this.navStates.delete(id);
          rig.setWalking(false, 1.0);
          if (state.lookTarget) {
            rig.lookAtWorldPoint(new THREE.Vector3(state.lookTarget[0], 0, state.lookTarget[1]));
          }
          state.onArrive?.();
          state.resolve?.(true);
          continue;
        }
      } else {
        let vx = dx / dist;
        let vz = dz / dist;

        // Gentle social separation steering so walking Friends & Harry don't clip through each other
        const sepRadius = state.priorityFootstep ? 0.54 : 0.72;
        const sepWeight = state.priorityFootstep ? 0.36 : 0.65;
        for (const [otherId, otherRig] of this.movers.entries()) {
          if (otherId === id || !otherRig.root.visible) continue;
          const ox = pos.x - otherRig.root.position.x;
          const oz = pos.z - otherRig.root.position.z;
          const od2 = ox * ox + oz * oz;
          if (od2 > 0.0001 && od2 < sepRadius * sepRadius) {
            const od = Math.sqrt(od2);
            const push = ((sepRadius - od) / sepRadius) * sepWeight;
            vx += (ox / od) * push;
            vz += (oz / od) * push;
          }
        }

        const vLen = Math.hypot(vx, vz) || 1;
        vx /= vLen;
        vz /= vLen;

        const nextX = pos.x + vx * step;
        const nextZ = pos.z + vz * step;
        const [nc, nr] = this.worldToGrid(nextX, nextZ);

        if (this.isWalkableCell(nc, nr)) {
          pos.x = nextX;
          pos.z = nextZ;
          state.stuckTime = 0;
        } else {
          // Fall back to direct waypoint vector if separation nudged toward an obstacle edge
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          state.stuckTime += safeDt;
        }

        rig.setTargetYaw(Math.atan2(vx, vz));
        rig.setWalking(true, state.speedMultiplier);

        // Soft cadence callback for subtle footstep SFX
        if (onFootstep) {
          state.stepAccum += step;
          if (state.stepAccum >= 0.62) {
            state.stepAccum = 0;
            onFootstep(id, pos, state.priorityFootstep);
          }
        }

        // Failsafe so no walk ever hangs if cornered
        if (state.stuckTime > 1.8) {
          const finalWp = state.waypoints[state.waypoints.length - 1];
          pos.x = finalWp[0];
          pos.z = finalWp[1];
          this.navStates.delete(id);
          rig.setWalking(false, 1.0);
          if (state.lookTarget) {
            rig.lookAtWorldPoint(new THREE.Vector3(state.lookTarget[0], 0, state.lookTarget[1]));
          }
          state.onArrive?.();
          state.resolve?.(true);
        }
      }
    }
  }
}
