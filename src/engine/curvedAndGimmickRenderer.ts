import {
  CurvedTerrainPiece,
  GimmickObject,
  RuntimeGimmickState,
  TilesetConfig,
  VisualQuality,
} from '../types/engine';

export function drawCurvedTerrainPieces(
  ctx: CanvasRenderingContext2D,
  pieces: CurvedTerrainPiece[],
  tileset: TilesetConfig,
  layerFilter: 'fg' | 'bg',
  isEditor: boolean,
  selectedIds?: Set<string>
) {
  for (const p of pieces) {
    const pieceLayer = p.layer || 'fg';
    if (pieceLayer !== layerFilter) continue;

    ctx.save();
    if (pieceLayer === 'bg') {
      ctx.globalAlpha = 0.72;
    }

    const rx = Math.max(12, p.radius);
    const ry = Math.max(12, p.radiusY ?? p.radius);
    const rotRad = ((p.rotationDeg ?? 0) * Math.PI) / 180;
    const rawStart = p.startDeg ?? 0;
    const rawEnd = p.endDeg ?? 360;
    const startRad = (rawStart * Math.PI) / 180 + rotRad;
    const endRad = (rawEnd * Math.PI) / 180 + rotRad;
    const isFull = Math.abs(rawEnd - rawStart) >= 359.5;
    const isLoop = p.collisionMode === 'loop_physical' || p.shape === 'loop_360';
    const thickness = Math.max(0, p.thickness);
    const inRx = Math.max(8, rx - thickness);
    const inRy = Math.max(8, ry - thickness);

    const fillMain =
      p.fillColor ||
      (p.style === 'brick'
        ? tileset.palette.brickColor
        : p.style === 'metal'
        ? '#334155'
        : p.style === 'checkered'
        ? '#92400E'
        : tileset.palette.soilPrimary);

    const trimMain =
      p.topColor ||
      (p.style === 'brick'
        ? tileset.palette.brickMortar
        : p.style === 'metal'
        ? '#94A3B8'
        : p.style === 'checkered'
        ? '#D97706'
        : tileset.palette.surfaceTop);

    ctx.beginPath();
    if (thickness > 0) {
      if (isFull) {
        ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2, false);
        ctx.ellipse(p.x, p.y, inRx, inRy, 0, 0, Math.PI * 2, true);
      } else {
        ctx.ellipse(p.x, p.y, rx, ry, 0, startRad, endRad, false);
        ctx.ellipse(p.x, p.y, inRx, inRy, 0, endRad, startRad, true);
        ctx.closePath();
      }
    } else {
      if (isFull) {
        ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(p.x, p.y);
        ctx.ellipse(p.x, p.y, rx, ry, 0, startRad, endRad, false);
        ctx.closePath();
      }
    }

    ctx.fillStyle = isLoop ? 'rgba(15, 23, 42, 0.42)' : fillMain;
    ctx.fill(thickness > 0 && isFull ? 'evenodd' : 'nonzero');

    // Classic 16-bit checkerboard, brick, or metallic texture clipped cleanly inside the exact solid shape
    ctx.save();
    ctx.clip(thickness > 0 && isFull ? 'evenodd' : 'nonzero');
    if (p.style === 'checkered' || p.style === 'terrain') {
      const cell = 16;
      const left = Math.floor((p.x - rx) / cell) * cell;
      const top = Math.floor((p.y - ry) / cell) * cell;
      ctx.fillStyle = p.style === 'checkered' ? '#B45309' : tileset.palette.soilSecondary;
      for (let gx = left; gx < p.x + rx; gx += cell) {
        for (let gy = top; gy < p.y + ry; gy += cell) {
          const ci = Math.floor((gx - left) / cell) + Math.floor((gy - top) / cell);
          if (ci % 2 === 0) ctx.fillRect(gx, gy, cell, cell);
        }
      }
    } else if (p.style === 'brick') {
      ctx.strokeStyle = tileset.palette.brickMortar;
      ctx.lineWidth = 1.5;
      for (let gy = p.y - ry; gy < p.y + ry; gy += 16) {
        ctx.beginPath();
        ctx.moveTo(p.x - rx, gy);
        ctx.lineTo(p.x + rx, gy);
        ctx.stroke();
      }
    } else if (p.style === 'metal') {
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(8, rx - 4), Math.max(8, ry - 4), 0, startRad, endRad);
      ctx.stroke();
    }

    // Draw surface trim INSET inside the clipped boundary so outer visual edge == exact hitbox!
    ctx.strokeStyle = p.collisionMode === 'one_way_top' ? '#38BDF8' : trimMain;
    if (thickness > 0 && (p.concave || p.collisionMode === 'inner_concave' || isLoop)) {
      ctx.lineWidth = 8; // 4px visible inside the band along inRx/inRy
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, inRx, inRy, 0, startRad, endRad);
      ctx.stroke();
    } else {
      ctx.lineWidth = 8; // 4px visible inside the outer surface boundary (rx, ry)
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, startRad, endRad);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp 1px boundary outline along exact hitbox edges
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (thickness > 0) {
      if (isFull) {
        ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2, false);
        ctx.moveTo(p.x + inRx, p.y);
        ctx.ellipse(p.x, p.y, inRx, inRy, 0, 0, Math.PI * 2, true);
      } else {
        ctx.ellipse(p.x, p.y, rx, ry, 0, startRad, endRad, false);
        ctx.ellipse(p.x, p.y, inRx, inRy, 0, endRad, startRad, true);
        ctx.closePath();
      }
    } else if (isFull) {
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(p.x, p.y);
      ctx.ellipse(p.x, p.y, rx, ry, 0, startRad, endRad, false);
      ctx.closePath();
    }
    ctx.stroke();

    // Editor selection: hitbox contour + start/end snap handles + center pivot
    if (isEditor && selectedIds?.has(p.id)) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(p.x - rx - 4, p.y - ry - 4, rx * 2 + 8, ry * 2 + 8);
      ctx.setLineDash([]);

      // Active walkable surface indicator
      const activeRx = thickness > 0 && (p.concave || p.collisionMode === 'inner_concave' || isLoop) ? inRx : rx;
      const activeRy = thickness > 0 && (p.concave || p.collisionMode === 'inner_concave' || isLoop) ? inRy : ry;
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, activeRx, activeRy, 0, startRad, endRad);
      ctx.stroke();
      ctx.setLineDash([]);

      // Endpoint snap handles
      if (!isFull) {
        const sx = p.x + Math.cos(startRad) * activeRx;
        const sy = p.y + Math.sin(startRad) * activeRy;
        const ex = p.x + Math.cos(endRad) * activeRx;
        const ey = p.y + Math.sin(endRad) * activeRy;
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center pivot handle
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

export function drawGimmicks(
  ctx: CanvasRenderingContext2D,
  sourceGimmicks: Array<RuntimeGimmickState | GimmickObject>,
  globalTick: number,
  isEditor: boolean,
  selectedIds?: Set<string>,
  renderLayer: 'behind_player' | 'front_water' = 'behind_player',
  visualQuality: VisualQuality = 'normal'
) {
  for (const raw of sourceGimmicks) {
    const isWater = raw.type === 'water_zone';
    if (renderLayer === 'front_water' && !isWater) continue;
    if (renderLayer === 'behind_player' && isWater) continue;

    const rt: RuntimeGimmickState | null = 'config' in raw ? (raw as RuntimeGimmickState) : null;
    const cfg: GimmickObject = rt ? rt.config : (raw as GimmickObject);

    ctx.save();

    if (raw.type === 'water_zone') {
      const hw = raw.width / 2;
      const hh = raw.height / 2;
      const topY = raw.y - hh;
      const bottomY = raw.y + hh;
      const leftX = raw.x - hw;
      const tint = cfg.waterTint || '#0284C7';
      const curVx = cfg.waterCurrentVx || 0;

      if (visualQuality === 'low') {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.40)';
        ctx.fillRect(leftX, topY, raw.width, raw.height);
        if (tint && tint !== '#0284C7') {
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = tint;
          ctx.fillRect(leftX, topY, raw.width, raw.height);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(leftX, topY, raw.width, 2);

        if (rt && rt.waterBubbles && rt.waterBubbles.length > 0) {
          for (const b of rt.waterBubbles) {
            if (b.respawnTimer > 0 || !b.big) continue;
            ctx.strokeStyle = '#E0F2FE';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(leftX, topY - 6, raw.width, raw.height + 6);
      ctx.clip();

      // Rich layered underwater body gradient
      const wGrad = ctx.createLinearGradient(0, topY, 0, bottomY);
      wGrad.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
      wGrad.addColorStop(0.35, 'rgba(14, 165, 233, 0.42)');
      wGrad.addColorStop(1, 'rgba(3, 105, 161, 0.68)');
      ctx.fillStyle = wGrad;
      ctx.beginPath();
      for (let wx = 0; wx <= raw.width; wx += 8) {
        const wy =
          topY +
          Math.sin((wx + globalTick * 2.4) * 0.065) * 2.2 +
          Math.cos((wx - globalTick * 1.5) * 0.11) * 1.1;
        if (wx === 0) ctx.moveTo(leftX + wx, wy);
        else ctx.lineTo(leftX + wx, wy);
      }
      ctx.lineTo(leftX + raw.width, bottomY);
      ctx.lineTo(leftX, bottomY);
      ctx.closePath();
      ctx.fill();

      if (tint && tint !== '#0284C7') {
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = tint;
        ctx.fillRect(leftX, topY, raw.width, raw.height);
        ctx.globalAlpha = 1;
      }

      // Vertical underwater caustic light rays
      if (raw.height >= 48) {
        ctx.fillStyle =
          visualQuality === 'fancy'
            ? 'rgba(224, 242, 254, 0.14)'
            : visualQuality === 'high'
            ? 'rgba(224, 242, 254, 0.11)'
            : 'rgba(224, 242, 254, 0.08)';
        const rayStep = visualQuality === 'fancy' ? 56 : 72;
        for (let rx = 18; rx < raw.width; rx += rayStep) {
          const sway = Math.sin(globalTick * 0.035 + rx * 0.05) * 10;
          ctx.beginPath();
          ctx.moveTo(leftX + rx - 10, topY + 2);
          ctx.lineTo(leftX + rx + 12, topY + 2);
          ctx.lineTo(leftX + rx + 26 + sway, bottomY);
          ctx.lineTo(leftX + rx - 18 + sway, bottomY);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Animated current flow streaks & chevrons if current is active
      if (Math.abs(curVx) > 0.1) {
        const dir = curVx > 0 ? 1 : -1;
        const speedPx = Math.max(1.2, Math.abs(curVx) * 1.5);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
        ctx.lineWidth = 1.6;
        for (let row = 22; row < raw.height - 12; row += 34) {
          const offset = ((globalTick * speedPx * dir + row * 19) % Math.max(64, raw.width) + Math.max(64, raw.width)) % Math.max(64, raw.width);
          const sx = leftX + offset;
          ctx.beginPath();
          ctx.moveTo(sx, topY + row);
          ctx.lineTo(sx + dir * 24, topY + row);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
        ctx.font = 'bold 12px monospace';
        const arrow = dir > 0 ? '>>>' : '<<<';
        ctx.fillText(arrow, raw.x - 14, raw.y);
      }

      // Ambient rising micro-bubbles
      const ambCount = Math.min(12, Math.max(2, Math.floor(raw.width / 80)));
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
      ctx.lineWidth = 1;
      for (let i = 0; i < ambCount; i++) {
        const bx = leftX + ((i * 73 + 24) % Math.max(24, raw.width - 16)) + Math.sin(globalTick * 0.08 + i) * 3;
        const travel = Math.max(24, raw.height - 8);
        const by = bottomY - 4 - ((globalTick * 0.9 + i * 29) % travel);
        ctx.beginPath();
        ctx.arc(bx, by, 2 + (i % 2), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Breathable Sonic-style Air Bubbles (with gleaming specular shine!)
      if (rt && rt.waterBubbles && rt.waterBubbles.length > 0) {
        for (const b of rt.waterBubbles) {
          if (b.respawnTimer > 0) continue;
          const r = b.big ? b.radius + Math.sin(globalTick * 0.18 + b.phase) * 1.1 : b.radius;
          ctx.fillStyle = b.big ? 'rgba(125, 211, 252, 0.34)' : 'rgba(186, 230, 253, 0.25)';
          ctx.strokeStyle = b.big ? '#E0F2FE' : 'rgba(224, 242, 254, 0.72)';
          ctx.lineWidth = b.big ? 1.8 : 1.1;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (b.big) {
            // Specular highlight dot
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(b.x - r * 0.35, b.y - r * 0.35, Math.max(1.8, r * 0.22), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Shimmering double surface wave crest
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let wx = 0; wx <= raw.width; wx += 8) {
        const wy =
          topY +
          1.5 +
          Math.sin((wx + globalTick * 2.4) * 0.065) * 2.2 +
          Math.cos((wx - globalTick * 1.5) * 0.11) * 1.1;
        if (wx === 0) ctx.moveTo(leftX + wx, wy);
        else ctx.lineTo(leftX + wx, wy);
      }
      ctx.stroke();

      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let wx = 0; wx <= raw.width; wx += 8) {
        const wy =
          topY +
          Math.sin((wx + globalTick * 2.4) * 0.065) * 2.2 +
          Math.cos((wx - globalTick * 1.5) * 0.11) * 1.1;
        if (wx === 0) ctx.moveTo(leftX + wx, wy);
        else ctx.lineTo(leftX + wx, wy);
      }
      ctx.stroke();

      ctx.restore();
    } else if (raw.type === 'collapsing_ledge') {
      const segCount = rt ? rt.collapsedSegments.length : Math.max(3, cfg.segments ?? 6);
      const segW = raw.width / segCount;
      const leftX = raw.x - raw.width / 2;
      const topY = raw.y - raw.height / 2;

      for (let i = 0; i < segCount; i++) {
        const fallY = rt ? rt.collapsedSegments[i] : 0;
        if (fallY > 180) continue;
        const sx = leftX + i * segW;
        const sy = topY + fallY;
        const shake = rt && rt.collapseTriggered && fallY === 0 ? Math.sin(globalTick * 1.8 + i) * 1.8 : 0;

        ctx.fillStyle = '#78350F';
        ctx.fillRect(sx + 1, sy + shake, segW - 2, raw.height);
        ctx.fillStyle = '#10B981';
        ctx.fillRect(sx + 1, sy + shake, segW - 2, 6);
        ctx.strokeStyle = '#090D16';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 1, sy + shake, segW - 2, raw.height);
      }
    } else if (raw.type === 'seesaw') {
      const tilt = rt ? rt.tiltAngle : 0;
      // Central triangular fulcrum
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(raw.x, raw.y);
      ctx.lineTo(raw.x - 14, raw.y + 22);
      ctx.lineTo(raw.x + 14, raw.y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Tilting plank
      ctx.save();
      ctx.translate(raw.x, raw.y);
      ctx.rotate(tilt);
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(-raw.width / 2, -5, raw.width, 10);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-raw.width / 2, -5, 16, 10);
      ctx.fillRect(raw.width / 2 - 16, -5, 16, 10);
      ctx.strokeStyle = '#090D16';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-raw.width / 2, -5, raw.width, 10);

      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (raw.type === 'spinning_barrel') {
      const by = raw.y + (rt ? rt.barrelOffsetY : 0);
      const hw = raw.width / 2;
      const hh = raw.height / 2;

      ctx.fillStyle = '#DC2626';
      ctx.fillRect(raw.x - hw, by - hh, raw.width, raw.height);
      // Carnival Night gold diamonds & stripes
      const stripeShift = (globalTick * 1.4) % raw.width;
      ctx.fillStyle = '#FACC15';
      for (let sx = -hw + (stripeShift % 20); sx < hw - 4; sx += 20) {
        ctx.fillRect(raw.x + sx, by - hh + 6, 8, raw.height - 12);
      }
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(raw.x - hw, by - hh, raw.width, 6);
      ctx.fillRect(raw.x - hw, by + hh - 6, raw.width, 6);
      ctx.strokeStyle = '#090D16';
      ctx.lineWidth = 2;
      ctx.strokeRect(raw.x - hw, by - hh, raw.width, raw.height);
    } else if (raw.type === 'launch_cannon') {
      const aimDeg = rt ? rt.cannonAngleDeg : (raw.rotationDeg || 0) - 90;
      const aimRad = (aimDeg * Math.PI) / 180;
      ctx.save();
      ctx.translate(raw.x, raw.y);
      ctx.rotate(aimRad);

      // Cannon Barrel
      ctx.fillStyle = '#334155';
      ctx.fillRect(-10, -14, 34, 28);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(16, -15, 8, 30);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(22, -11, 6, 22);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -14, 34, 28);

      // Aim chevron indicator
      ctx.fillStyle = rt && rt.triggerFlash > 0 ? '#F97316' : '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.lineTo(25, -5);
      ctx.lineTo(25, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Base hub
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(raw.x, raw.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(raw.x, raw.y, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (raw.type === 'pulley_handle') {
      const length = Math.max(48, cfg.length ?? 220);
      const rad = ((raw.rotationDeg || 0) * Math.PI) / 180;
      const endX = raw.x + Math.cos(rad) * length;
      const endY = raw.y + Math.sin(rad) * length;

      // Steel Overhead Zip Rail
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(raw.x, raw.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // End anchors
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(raw.x, raw.y, 5, 0, Math.PI * 2);
      ctx.arc(endX, endY, 5, 0, Math.PI * 2);
      ctx.fill();

      // Moving Pulley Handle
      const tPos = rt ? rt.pulleyPos : 0;
      const hx = raw.x + Math.cos(rad) * (tPos * length);
      const hy = raw.y + Math.sin(rad) * (tPos * length);
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx, hy + 16);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(hx - 11, hy + 14, 22, 5);
    } else if (raw.type === 'bouncy_mushroom') {
      const squash = rt ? rt.mushroomSquash : 0;
      const scaleX = 1 + squash * 0.28;
      const scaleY = 1 - squash * 0.35;
      ctx.save();
      ctx.translate(raw.x, raw.y);
      ctx.rotate(((raw.rotationDeg || 0) * Math.PI) / 180);
      ctx.scale(scaleX, scaleY);

      // Stem
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-10, -2, 20, raw.height * 0.55);
      // Vibrant Mushroom Hill Cap
      ctx.fillStyle = '#DB2777';
      ctx.beginPath();
      ctx.ellipse(0, -4, raw.width * 0.52, raw.height * 0.45, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // White spots
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-raw.width * 0.22, -10, 4.5, 0, Math.PI * 2);
      ctx.arc(0, -14, 5.5, 0, Math.PI * 2);
      ctx.arc(raw.width * 0.22, -10, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (raw.type === 'gravity_flip') {
      const hw = raw.width / 2;
      const hh = raw.height / 2;
      const pulse = 0.35 + 0.2 * Math.sin(globalTick * 0.12);
      const isUp = cfg.gravityDir !== 1;
      ctx.fillStyle = isUp ? `rgba(168, 85, 247, ${pulse * 0.5})` : `rgba(6, 182, 212, ${pulse * 0.5})`;
      ctx.fillRect(raw.x - hw, raw.y - hh, raw.width, raw.height);
      ctx.strokeStyle = isUp ? '#C084FC' : '#22D3EE';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(raw.x - hw, raw.y - hh, raw.width, raw.height);
      ctx.setLineDash([]);

      // Animated Gravity Arrows
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      for (let i = -1; i <= 1; i++) {
        const ax = raw.x + i * (raw.width * 0.26);
        const shift = ((globalTick * (isUp ? -1.2 : 1.2) + i * 16) % (hh * 1.4) + hh * 1.4) % (hh * 1.4) - hh * 0.7;
        const ay = raw.y + shift;
        ctx.beginPath();
        if (isUp) {
          ctx.moveTo(ax - 6, ay + 5);
          ctx.lineTo(ax, ay - 5);
          ctx.lineTo(ax + 6, ay + 5);
        } else {
          ctx.moveTo(ax - 6, ay - 5);
          ctx.lineTo(ax, ay + 5);
          ctx.lineTo(ax + 6, ay - 5);
        }
        ctx.stroke();
      }
    }

    if (isEditor && selectedIds?.has(raw.id)) {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(raw.x - raw.width / 2 - 4, raw.y - raw.height / 2 - 4, raw.width + 8, raw.height + 8);
      ctx.setLineDash([]);
    }

    ctx.restore();
  }
}
