import {
  CurvedTerrainPiece,
  LevelData,
  PlayerEntity,
  TileType,
} from '../types/engine';

export const PLAYER_COLLISION_RADIUS = 16;
export const CURVE_WALL_STICK_MIN_SPEED = 2.6;
export const CURVE_CEILING_STICK_MIN_SPEED = 3.2;
export const CURVE_AIR_STEEP_ATTACH_MIN_SPEED = 3.8;
const TILE_SIZE = 32;

export interface CurveSurfaceHit {
  pieceId: string;
  isLoopTrack: boolean;
  isConcaveSurface: boolean;
  isOneWay: boolean;
  surfaceX: number;
  surfaceY: number;
  nx: number; // Unit normal pointing toward open air
  ny: number;
  groundAngle: number; // Math.atan2(nx, -ny)
  signedDist: number; // Distance from surface along normal (>0 = outside solid, <0 = penetrating)
  centerX: number;
  centerY: number;
  trackRadius: number;
}

function normalizeAngleRad(a: number): number {
  let res = a % (Math.PI * 2);
  if (res < 0) res += Math.PI * 2;
  return res;
}

function angleDiffSigned(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function isAngleInArc(thetaRad: number, startRad: number, endRad: number): boolean {
  const span = endRad - startRad;
  if (Math.abs(span) >= Math.PI * 1.99) return true;
  const s = normalizeAngleRad(startRad);
  const e = normalizeAngleRad(endRad);
  const t = normalizeAngleRad(thetaRad);
  if (span >= 0) {
    if (s <= e) return t >= s - 0.025 && t <= e + 0.025;
    return t >= s - 0.025 || t <= e + 0.025;
  } else {
    if (e <= s) return t >= e - 0.025 && t <= s + 0.025;
    return t >= e - 0.025 || t <= s + 0.025;
  }
}

/**
 * Closest point on a 2D line segment (ax,ay)-(bx,by) to (px,py).
 */
function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number; dist: number; nx: number; ny: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  let t = 0;
  if (lenSq > 1e-6) {
    t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  const dist = Math.hypot(dx, dy);
  let nx = 0;
  let ny = -1;
  if (dist > 1e-5) {
    nx = dx / dist;
    ny = dy / dist;
  } else if (lenSq > 1e-6) {
    const inv = 1 / Math.sqrt(lenSq);
    nx = aby * inv;
    ny = -abx * inv;
  }
  return { x: cx, y: cy, dist, nx, ny };
}

/**
 * Refines parameter theta so (ax*cos(theta), ay*sin(theta)) is the true orthogonal
 * closest point on an ellipse to local point (dx, dy).
 */
function solveEllipseClosestTheta(dx: number, dy: number, ax: number, ay: number): number {
  let theta = Math.atan2(dy / ay, dx / ax);
  if (Math.abs(ax - ay) > 0.5) {
    const c = ay * ay - ax * ax;
    for (let i = 0; i < 3; i++) {
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const f = c * sinT * cosT + ax * dx * sinT - ay * dy * cosT;
      const fp = c * (cosT * cosT - sinT * sinT) + ax * dx * cosT + ay * dy * sinT;
      if (Math.abs(fp) > 1e-5) {
        const step = Math.max(-0.35, Math.min(0.35, f / fp));
        theta -= step;
      }
    }
  }
  return theta;
}

/**
 * Extracts nearby TileType.LOOP_HEAD blocks from the grid and represents them
 * as physical 360-degree inner-track circular curves matching renderer.ts 1:1.
 */
function gatherLoopHeadDescriptors(
  px: number,
  py: number,
  grid: number[][],
  level: LevelData
): Array<{ id: string; centerX: number; centerY: number; innerRadius: number; bottomY: number }> {
  const result: Array<{
    id: string;
    centerX: number;
    centerY: number;
    innerRadius: number;
    bottomY: number;
  }> = [];

  const minTx = Math.max(0, Math.floor((px - 240) / TILE_SIZE));
  const maxTx = Math.min(level.width - 1, Math.floor((px + 120) / TILE_SIZE));
  const minTy = Math.max(0, Math.floor((py - 240) / TILE_SIZE));
  const maxTy = Math.min(level.height - 1, Math.floor((py + 120) / TILE_SIZE));

  for (let ty = minTy; ty <= maxTy; ty++) {
    const row = grid[ty];
    if (!row) continue;
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (row[tx] === TileType.LOOP_HEAD) {
        const innerRadius = 80;
        const bottomY = (ty + 6) * TILE_SIZE;
        result.push({
          id: `loop_head_${tx}_${ty}`,
          centerX: tx * TILE_SIZE + 96,
          centerY: bottomY - innerRadius,
          innerRadius,
          bottomY,
        });
      }
    }
  }
  return result;
}

/**
 * Computes whether a player is inside a physical 360° loop
 * and manages clean single-pass 2-plane (entry -> over top -> exit) switching.
 */
export function updateLoopPlaneState(
  player: PlayerEntity,
  grid: number[][],
  level: LevelData
): { activeLoopId: string | null; centerX: number; centerY: number; radius: number } | null {
  const curves = level.curvedTiles || [];
  const loopHeads = gatherLoopHeadDescriptors(player.x, player.y, grid, level);

  const candidateLoops: Array<{
    id: string;
    centerX: number;
    centerY: number;
    radius: number;
    bottomY: number;
  }> = [...loopHeads.map((l) => ({ ...l, radius: l.innerRadius }))];

  for (const c of curves) {
    if (c.layer === 'bg') continue;
    if (c.collisionMode === 'loop_physical' || c.shape === 'loop_360') {
      const innerR = c.thickness > 0 ? Math.max(24, c.radius - c.thickness) : c.radius;
      candidateLoops.push({
        id: c.id,
        centerX: c.x,
        centerY: c.y,
        radius: innerR,
        bottomY: c.y + innerR,
      });
    }
  }

  let active: { id: string; centerX: number; centerY: number; radius: number; bottomY: number } | null = null;
  let bestDist = Infinity;

  for (const lp of candidateLoops) {
    const dist = Math.hypot(player.x - lp.centerX, player.y - lp.centerY);
    if (dist <= lp.radius + 54 && dist < bestDist) {
      bestDist = dist;
      active = lp;
    }
  }

  if (!active) {
    player.loopPlane = 0;
    player.loopEntryDir = 0;
    return null;
  }

  const dx = player.x - active.centerX;
  const dy = player.y - active.centerY;

  if ((player.loopPlane ?? 0) === 0) {
    // Remember which direction we entered/climbed so the exit knows which wall to ignore!
    if (!player.loopEntryDir && dy < active.radius * 0.45 && Math.abs(player.groundAngle) > 0.45) {
      if (dx > 8) player.loopEntryDir = 1;
      else if (dx < -8) player.loopEntryDir = -1;
    }
    // Crossover switch in upper half of loop: once over the apex, lock to exit plane (1)
    if (dy < -active.radius * 0.25) {
      player.loopPlane = 1;
      if (!player.loopEntryDir) {
        player.loopEntryDir = (player.gsp >= 0 ? 1 : -1) as 1 | -1;
      }
    }
  } else {
    // On exit plane (1): STAY on plane 1 until completely leaving the loop radius,
    // OR only reset if the player stopped/turned around inside the bottom flat zone.
    if (
      dy > active.radius * 0.65 &&
      Math.abs(player.groundAngle) < 0.25 &&
      Math.abs(player.gsp) < 0.75 &&
      Math.abs(player.vx) < 0.75
    ) {
      player.loopPlane = 0;
      player.loopEntryDir = 0;
    }
  }

  return {
    activeLoopId: active.id,
    centerX: active.centerX,
    centerY: active.centerY,
    radius: active.radius,
  };
}

/**
 * Evaluates exact closest surface hit between player collider center (px, py)
 * and a single CurvedTerrainPiece matching drawCurvedTerrainPieces 1:1.
 */
function evalCurvedPiece(
  px: number,
  py: number,
  piece: CurvedTerrainPiece,
  player: PlayerEntity
): CurveSurfaceHit | null {
  const rx = Math.max(12, piece.radius);
  const ry = Math.max(12, piece.radiusY ?? piece.radius);
  const rotRad = ((piece.rotationDeg ?? 0) * Math.PI) / 180;
  const rawStartDeg = piece.startDeg ?? 0;
  const rawEndDeg = piece.endDeg ?? 360;
  const startRad = (rawStartDeg * Math.PI) / 180 + rotRad;
  const endRad = (rawEndDeg * Math.PI) / 180 + rotRad;
  const arcSpan = Math.abs(rawEndDeg - rawStartDeg);
  const isFullCircle = arcSpan >= 359.5;
  const isLoop = piece.collisionMode === 'loop_physical' || piece.shape === 'loop_360';
  const isOneWay = piece.collisionMode === 'one_way_top';
  const gravDir = player.gravityDir ?? 1;

  const dx = px - piece.x;
  const dy = py - piece.y;

  // Quick AABB rejection
  const boundR = Math.max(rx, ry) + PLAYER_COLLISION_RADIUS + 18;
  if (Math.abs(dx) > boundR || Math.abs(dy) > boundR) return null;

  const thickness = Math.max(0, piece.thickness);
  const inRx = Math.max(8, rx - thickness);
  const inRy = Math.max(8, ry - thickness);

  // Physical 360° loop 2-plane gate filtering (enter cleanly, climb once, exit cleanly!)
  if (isLoop) {
    const plane = player.loopPlane ?? 0;
    const isBottomZone = dy > inRy * 0.35;
    const dir =
      player.loopEntryDir ||
      (player.gsp !== 0
        ? Math.sign(player.gsp)
        : player.vx !== 0
        ? Math.sign(player.vx)
        : player.facing);

    if (isBottomZone) {
      const horizSpd = Math.max(Math.abs(player.gsp), Math.abs(player.vx));
      if (plane === 0) {
        // Require running momentum to begin climbing vertical loop wall
        if (!player.onCurveSurface && horizSpd < 1.8 && Math.abs(player.groundAngle) < 0.25) {
          return null;
        }
        // Entering Left -> Right on plane 0: ignore left wall while crossing entry center
        if (dir > 0 && dx < -4 && Math.abs(player.groundAngle) < 0.45) {
          return null;
        }
        // Entering Right -> Left on plane 0: ignore right wall while crossing entry center
        if (dir < 0 && dx > 4 && Math.abs(player.groundAngle) < 0.45) {
          return null;
        }
      } else {
        // Exiting on plane 1! Ignore the upward-climb side completely so Sonic shoots out!
        if (dir > 0 && dx > -8) {
          return null;
        }
        if (dir < 0 && dx < 8) {
          return null;
        }
      }
    }
  }

  // Exact angular position relative to ellipse center
  const angleParam = Math.atan2(dy / ry, dx / rx);
  const inSector = isFullCircle || isAngleInArc(angleParam, startRad, endRad);

  // If outside an open arc sector, check finite endpoints/caps so hitbox matches visual geometry!
  if (!inSector) {
    const dStart = Math.abs(angleDiffSigned(angleParam, startRad));
    const dEnd = Math.abs(angleDiffSigned(angleParam, endRad));
    const nearBoundaryAngle = dStart <= dEnd ? startRad : endRad;

    if (isLoop) return null;

    if (thickness > 0) {
      // Check end-cap flat face of the shell band [inR .. R]
      const ax = piece.x + Math.cos(nearBoundaryAngle) * inRx;
      const ay = piece.y + Math.sin(nearBoundaryAngle) * inRy;
      const bx = piece.x + Math.cos(nearBoundaryAngle) * rx;
      const by = piece.y + Math.sin(nearBoundaryAngle) * ry;
      const seg = closestPointOnSegment(px, py, ax, ay, bx, by);
      if (seg.dist > PLAYER_COLLISION_RADIUS + 8) return null;
      if (isOneWay && seg.ny > -0.25) return null;

      return {
        pieceId: piece.id,
        isLoopTrack: false,
        isConcaveSurface: false,
        isOneWay,
        surfaceX: seg.x,
        surfaceY: seg.y,
        nx: seg.nx,
        ny: seg.ny,
        groundAngle: Math.atan2(seg.nx, -seg.ny),
        signedDist: seg.dist,
        centerX: piece.x,
        centerY: piece.y,
        trackRadius: rx,
      };
    } else {
      // Solid sector pie wedge (center -> arc edge)
      const bx = piece.x + Math.cos(nearBoundaryAngle) * rx;
      const by = piece.y + Math.sin(nearBoundaryAngle) * ry;
      const seg = closestPointOnSegment(px, py, piece.x, piece.y, bx, by);
      // Determine which side of the radial ray is inside the wedge vs outside
      const edgeAngle = Math.atan2(by - piece.y, bx - piece.x);
      const midArcAngle = (startRad + endRad) * 0.5;
      const inwardDir = Math.cos(midArcAngle - edgeAngle) * 0 + Math.sin(midArcAngle - edgeAngle);
      void inwardDir;
      if (seg.dist > PLAYER_COLLISION_RADIUS + 8) return null;
      if (isOneWay && seg.ny > -0.25) return null;

      // Ensure normal pushes AWAY from the wedge interior
      const midX = piece.x + Math.cos(midArcAngle) * (rx * 0.5);
      const midY = piece.y + Math.sin(midArcAngle) * (ry * 0.5);
      let nx = seg.nx;
      let ny = seg.ny;
      if ((midX - seg.x) * nx + (midY - seg.y) * ny > 0) {
        nx = -nx;
        ny = -ny;
      }

      return {
        pieceId: piece.id,
        isLoopTrack: false,
        isConcaveSurface: false,
        isOneWay,
        surfaceX: seg.x,
        surfaceY: seg.y,
        nx,
        ny,
        groundAngle: Math.atan2(nx, -ny),
        signedDist: (px - seg.x) * nx + (py - seg.y) * ny,
        centerX: piece.x,
        centerY: piece.y,
        trackRadius: rx,
      };
    }
  }

  // Decide whether interacting with inner concave rim or outer convex rim
  let useInner = false;
  if (isLoop) {
    useInner = true;
  } else if (thickness > 0) {
    const normOuter = Math.hypot(dx / rx, dy / ry);
    const normInner = Math.hypot(dx / inRx, dy / inRy);
    const ratio = (inRx / rx + inRy / ry) * 0.5;
    const midBand = (1 + ratio) * 0.5;

    if (isOneWay) {
      // One-way top bridges only support on their top outer arc
      useInner = false;
      if (normOuter < midBand - 0.1) return null;
    } else if (piece.collisionMode === 'inner_concave') {
      // Inside cavity or approaching inner ramp -> inner track; approaching far back wall -> outer rim
      useInner = normOuter <= midBand || normInner <= 1.08;
    } else {
      // Solid annular shell band [inR .. R]: pick whichever face is closer
      useInner = normOuter < midBand;
    }
  }

  if (useInner) {
    const theta = solveEllipseClosestTheta(dx, dy, inRx, inRy);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const sx = piece.x + cosT * inRx;
    const sy = piece.y + sinT * inRy;

    // Outward normal of inner concave wall points INWARD toward cavity center
    let nx = -(cosT / inRx);
    let ny = -(sinT / inRy);
    const nLen = Math.hypot(nx, ny) || 1;
    nx /= nLen;
    ny /= nLen;

    const signedDist = (px - sx) * nx + (py - sy) * ny;
    // Do not grab players who are outside the outer shell!
    const shellDepth = thickness > 0 ? thickness + 10 : 32;
    if (signedDist < -shellDepth) return null;
    if (isOneWay && -ny * gravDir < 0.25) return null;

    return {
      pieceId: piece.id,
      isLoopTrack: isLoop,
      isConcaveSurface: true,
      isOneWay,
      surfaceX: sx,
      surfaceY: sy,
      nx,
      ny,
      groundAngle: Math.atan2(nx, -ny),
      signedDist,
      centerX: piece.x,
      centerY: piece.y,
      trackRadius: inRx,
    };
  } else {
    // Outer convex rim (circles, domes, outer rim of curved blocks)
    if (isLoop) return null;
    const theta = solveEllipseClosestTheta(dx, dy, rx, ry);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const sx = piece.x + cosT * rx;
    const sy = piece.y + sinT * ry;

    let nx = cosT / rx;
    let ny = sinT / ry;
    const nLen = Math.hypot(nx, ny) || 1;
    nx /= nLen;
    ny /= nLen;

    const signedDist = (px - sx) * nx + (py - sy) * ny;
    // If finite thickness shell, never teleport player from hollow empty cavity inside!
    const maxSolidDepth = thickness > 0 ? thickness + 10 : Math.max(rx, ry) * 0.7;
    if (signedDist < -maxSolidDepth) return null;

    if (isOneWay && -ny * gravDir < 0.25) return null;

    return {
      pieceId: piece.id,
      isLoopTrack: false,
      isConcaveSurface: false,
      isOneWay,
      surfaceX: sx,
      surfaceY: sy,
      nx,
      ny,
      groundAngle: Math.atan2(nx, -ny),
      signedDist,
      centerX: piece.x,
      centerY: piece.y,
      trackRadius: rx,
    };
  }
}

/**
 * Queries the closest ground/track curved surface for snapping & tangent running.
 * Prevents the Sticky Glitch by never attracting to convex undersides/ceilings!
 */
export function queryCurveGroundSurface(
  px: number,
  py: number,
  player: PlayerEntity,
  grid: number[][],
  level: LevelData
): CurveSurfaceHit | null {
  if ((player.curveDetachCooldown ?? 0) > 0) {
    return null;
  }

  const curves = level.curvedTiles || [];
  const loopHeads = gatherLoopHeadDescriptors(px, py, grid, level);

  const allPieces: CurvedTerrainPiece[] = [...curves];
  for (const lh of loopHeads) {
    allPieces.push({
      id: lh.id,
      shape: 'loop_360',
      x: lh.centerX,
      y: lh.centerY,
      radius: lh.innerRadius + 16,
      thickness: 16,
      startDeg: 0,
      endDeg: 360,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'loop_physical',
      style: 'terrain',
    });
  }

  const gravDir = player.gravityDir ?? 1;
  let best: CurveSurfaceHit | null = null;
  let bestScore = Infinity;

  for (const piece of allPieces) {
    if (piece.layer === 'bg') continue;
    const hit = evalCurvedPiece(px, py, piece, player);
    if (!hit) continue;

    const normalAgainstGravity = -hit.ny * gravDir;

    // Speed-gated curved adhesion ("sticking"):
    // - One-way bridges only catch top surfaces
    // - Steep walls and upside-down curved surfaces (both convex circles & concave loops/pipes)
    //   stick ONLY above the minimum tangential speed threshold, detaching cleanly at low speeds!
    if (normalAgainstGravity <= 0.25) {
      if (hit.isOneWay) continue;
      const tangSpd = Math.abs(
        player.onGround
          ? player.gsp
          : player.vx * Math.cos(hit.groundAngle) + player.vy * Math.sin(hit.groundAngle)
      );
      const minSpd = !player.onGround
        ? CURVE_AIR_STEEP_ATTACH_MIN_SPEED
        : normalAgainstGravity <= -0.05
        ? CURVE_CEILING_STICK_MIN_SPEED
        : CURVE_WALL_STICK_MIN_SPEED;
      if (tangSpd < minSpd) continue;
    }

    const gap = hit.signedDist - PLAYER_COLLISION_RADIUS;
    const maxGap = player.onGround ? 14 : 4;
    const minGap = -20;
    if (gap < minGap || gap > maxGap) continue;

    // One-way tops only catch when moving downward into the surface
    const velIntoSurface = -(player.vx * hit.nx + player.vy * hit.ny);
    if (hit.isOneWay && !player.onGround && velIntoSurface < -0.5) continue;

    const angleDiff = Math.abs(angleDiffSigned(hit.groundAngle, player.groundAngle));
    const score = Math.abs(gap) + (player.onGround ? angleDiff * 14 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = hit;
    }
  }

  return best;
}

/**
 * Resolves solid wall/ceiling/floor penetration against all CurvedTerrainPieces
 * when airborne, without sticking the player to the bottom or vertical side of convex circles!
 */
export function resolveCurveSolidsForAirborne(
  player: PlayerEntity,
  grid: number[][],
  level: LevelData
): CurveSurfaceHit | null {
  const curves = level.curvedTiles || [];
  const loopHeads = gatherLoopHeadDescriptors(player.x, player.y, grid, level);

  const allPieces: CurvedTerrainPiece[] = [...curves];
  for (const lh of loopHeads) {
    allPieces.push({
      id: lh.id,
      shape: 'loop_360',
      x: lh.centerX,
      y: lh.centerY,
      radius: lh.innerRadius + 16,
      thickness: 16,
      startDeg: 0,
      endDeg: 360,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'loop_physical',
      style: 'terrain',
    });
  }

  let strongestHit: CurveSurfaceHit | null = null;
  const gravDir = player.gravityDir ?? 1;

  for (const piece of allPieces) {
    if (piece.layer === 'bg') continue;
    const hit = evalCurvedPiece(player.x, player.y, piece, player);
    if (!hit) continue;

    const pen = PLAYER_COLLISION_RADIUS - hit.signedDist;
    if (pen <= 0 || pen > 36) continue;

    const velAlongNormal = player.vx * hit.nx + player.vy * hit.ny;
    // One-way only blocks when moving into top against normal
    if (hit.isOneWay && velAlongNormal >= 0) continue;
    if (hit.isOneWay && pen > 14 && velAlongNormal > -1.5) continue;

    // Push player cleanly out along exact surface normal
    player.x += hit.nx * pen;
    player.y += hit.ny * pen;

    const normalAgainstGravity = -hit.ny * gravDir;
    const tangentX = Math.cos(hit.groundAngle);
    const tangentY = Math.sin(hit.groundAngle);
    const tangentSpeed = player.vx * tangentX + player.vy * tangentY;

    // Speed-Gated Sticky Attachment:
    // - Land on top of ANY surface where normal opposes gravity (normalAgainstGravity > 0.25)
    // - Stick onto steep/upside-down curved surfaces ONLY when fast enough (>= 3.8)
    //   and NOT suppressed by jump/low-speed curveDetachCooldown!
    const canAttachToCurve =
      (player.curveDetachCooldown ?? 0) === 0 &&
      velAlongNormal < 0.5 &&
      (normalAgainstGravity > 0.25 ||
        (!hit.isOneWay && Math.abs(tangentSpeed) >= CURVE_AIR_STEEP_ATTACH_MIN_SPEED));

    if (canAttachToCurve) {
      if (Math.abs(hit.groundAngle) > 0.35) {
        player.gsp = tangentSpeed;
      } else {
        player.gsp =
          Math.abs(player.vx) >= Math.abs(player.vy) * 0.45 ? player.vx : tangentSpeed;
      }
      player.groundAngle = hit.groundAngle;
      player.surfaceNormalX = hit.nx;
      player.surfaceNormalY = hit.ny;
      player.onGround = true;
      player.onCurveSurface = true;
      player.vx = Math.cos(hit.groundAngle) * player.gsp;
      player.vy = Math.sin(hit.groundAngle) * player.gsp;
      strongestHit = hit;
    } else if (velAlongNormal < 0) {
      // Solid bonk / slide along surface without sticking (e.g., hitting underside or vertical side of a circle)
      player.vx -= hit.nx * velAlongNormal;
      player.vy -= hit.ny * velAlongNormal;
      if (hit.ny * gravDir > 0.65) {
        // Ceiling bonk: ensure vertical velocity stops fighting the ceiling
        if (gravDir === 1) player.vy = Math.max(0.2, player.vy);
        else player.vy = Math.min(-0.2, player.vy);
      }
    }
  }

  return strongestHit;
}
