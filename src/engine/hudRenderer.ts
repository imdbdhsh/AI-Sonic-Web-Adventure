import { CHAOS_EMERALD_INFO, CHARACTER_SPECS, SUPER_EMERALD_INFO } from '../data/presets';
import { ActiveBoss, LevelData, PlayerEntity, VisualQuality } from '../types/engine';
import { TILE_SIZE } from './physicsEngine';

export interface InGameHudOptions {
  viewWidth: number;
  viewHeight: number;
  player: PlayerEntity;
  partner?: PlayerEntity | null;
  level: LevelData;
  elapsedMs: number;
  globalTick: number;
  chaosEmeralds: boolean[];
  superEmeralds: boolean[];
  activeBoss?: ActiveBoss | null;
  playerLabel?: string; // e.g. 'P1' or 'P2' in split screen
  compact?: boolean;
  showZoneCard?: boolean;
  hasTouchControls?: boolean;
  visualQuality?: VisualQuality;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function formatTimeMs(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const cs = Math.floor((Math.max(0, ms) % 1000) / 10);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function drawInGameHud(ctx: CanvasRenderingContext2D, opts: InGameHudOptions) {
  const {
    viewWidth,
    viewHeight,
    player,
    partner,
    level,
    elapsedMs,
    globalTick,
    chaosEmeralds,
    superEmeralds,
    activeBoss,
    playerLabel,
    compact = false,
    showZoneCard = true,
    hasTouchControls = false,
    visualQuality = 'normal',
  } = opts;

  const spec = CHARACTER_SPECS[player.character];
  const accentColor = player.isHyper
    ? '#38BDF8'
    : player.isSuper
    ? '#FACC15'
    : spec.primaryColor;

  ctx.save();

  // 1. TOP-LEFT CLASSIC SONIC TELEMETRY CARD (SCORE, TIME, RINGS)
  const pad = compact ? 10 : 14;
  const cardW = compact ? 168 : 196;
  const cardH = compact ? 70 : 80;
  const cardX = pad;
  const cardY = pad;

  // Drop shadow
  if (visualQuality !== 'low') {
    ctx.fillStyle = 'rgba(4, 7, 15, 0.55)';
    drawRoundedRect(ctx, cardX + 2, cardY + 3, cardW, cardH, 10);
    ctx.fill();
  }

  // Frosted dark glass panel
  const bgGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  bgGrad.addColorStop(0, 'rgba(13, 19, 36, 0.88)');
  bgGrad.addColorStop(1, 'rgba(9, 13, 25, 0.80)');
  ctx.fillStyle = bgGrad;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 10);
  ctx.fill();

  // Left vertical Sonic accent strip
  ctx.fillStyle = accentColor;
  drawRoundedRect(ctx, cardX, cardY, 4, cardH, 2);
  ctx.fill();

  // Crisp subtle border
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 10);
  ctx.stroke();

  const rowX = cardX + 14;
  const valRightX = cardX + cardW - 12;
  const rowStep = compact ? 21 : 24;
  const y1 = cardY + (compact ? 20 : 23);
  const y2 = y1 + rowStep;
  const y3 = y2 + rowStep;

  // SCORE Row
  ctx.font = `800 ${compact ? 11 : 12}px "JetBrains Mono", monospace`;
  ctx.fillStyle = '#FACC15';
  ctx.textAlign = 'left';
  ctx.fillText('SCORE', rowX, y1);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${compact ? 12 : 14}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(player.score).padStart(6, '0'), valRightX, y1);

  // TIME Row
  const overNineMin = elapsedMs >= 9 * 60 * 1000;
  const flashTime = overNineMin && Math.floor(globalTick / 16) % 2 === 0;
  ctx.font = `800 ${compact ? 11 : 12}px "JetBrains Mono", monospace`;
  ctx.fillStyle = flashTime ? '#FB7185' : '#FACC15';
  ctx.textAlign = 'left';
  ctx.fillText('TIME', rowX, y2);
  ctx.fillStyle = flashTime ? '#FECDD3' : '#F8FAFC';
  ctx.font = `700 ${compact ? 12 : 14}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(formatTimeMs(elapsedMs), valRightX, y2);

  // RINGS Row (with animated gleaming Golden Ring icon!)
  const ringZero = player.rings === 0;
  const zeroFlash = ringZero && Math.floor(globalTick / 15) % 2 === 0;

  // Spinning mini golden ring icon
  const ringIconX = rowX + 6;
  const ringIconY = y3 - 4.5;
  const spinScaleX = Math.max(0.28, Math.abs(Math.cos(globalTick * 0.1)));
  ctx.save();
  ctx.translate(ringIconX, ringIconY);
  ctx.scale(spinScaleX, 1);
  ctx.strokeStyle = zeroFlash ? '#FB7185' : '#FACC15';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(-1, -1, 4.2, Math.PI, Math.PI * 1.65);
  ctx.stroke();
  ctx.restore();

  ctx.font = `800 ${compact ? 11 : 12}px "JetBrains Mono", monospace`;
  ctx.fillStyle = zeroFlash ? '#FB7185' : '#FACC15';
  ctx.textAlign = 'left';
  ctx.fillText('RINGS', rowX + 16, y3);

  ctx.fillStyle = zeroFlash ? '#FDA4AF' : player.isHyper ? '#7DD3FC' : '#FEF08A';
  ctx.font = `800 ${compact ? 13 : 15}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(player.rings), valRightX, y3);

  // Contextual Status Strip below top-left card (Water O2, Shield, Gravity)
  let statusY = cardY + cardH + 7;
  if (player.inWater) {
    // Subtle underwater atmospheric tint overlay
    if (visualQuality !== 'low') {
      ctx.fillStyle = visualQuality === 'fancy' ? 'rgba(14, 116, 144, 0.14)' : 'rgba(14, 116, 144, 0.10)';
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    const maxSec = Math.max(1, Math.round((player.maxBreathFrames ?? 900) / 30));
    const remSec = Math.max(0, Math.ceil((player.breathTimer ?? 900) / 30));
    const ratio = Math.max(0, Math.min(1, remSec / maxSec));
    const urgent = remSec <= 8;
    const blink = urgent && Math.floor(globalTick / 10) % 2 === 0;

    ctx.fillStyle = blink ? 'rgba(136, 19, 55, 0.88)' : 'rgba(8, 47, 73, 0.85)';
    drawRoundedRect(ctx, cardX, statusY, cardW, 22, 6);
    ctx.fill();
    ctx.strokeStyle = urgent ? '#FB7185' : '#38BDF8';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, cardX, statusY, cardW, 22, 6);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.fillStyle = urgent ? '#FECDD3' : '#BAE6FD';
    ctx.fillText(`O₂ ${remSec}s`, cardX + 8, statusY + 14.5);

    const barX = cardX + 56;
    const barW = cardW - 64;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(barX, statusY + 7, barW, 7);
    ctx.fillStyle = urgent ? '#F43F5E' : '#38BDF8';
    ctx.fillRect(barX, statusY + 7, barW * ratio, 7);
    statusY += 27;

    if (remSec <= 5 && player.shield !== 'bubble' && !player.isSuper) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `900 ${compact ? 22 : 28}px "JetBrains Mono", monospace`;
      ctx.fillStyle = 'rgba(9, 13, 25, 0.65)';
      ctx.fillText(String(remSec), viewWidth / 2 + 2, 56 + 2);
      ctx.fillStyle = blink ? '#FB7185' : '#BAE6FD';
      ctx.fillText(String(remSec), viewWidth / 2, 56);
      ctx.restore();
    }
  }

  if ((player.gravityDir ?? 1) === -1) {
    ctx.fillStyle = 'rgba(88, 28, 135, 0.86)';
    drawRoundedRect(ctx, cardX, statusY, 128, 20, 6);
    ctx.fill();
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, cardX, statusY, 128, 20, 6);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F3E8FF';
    ctx.fillText('REV-G ↑ INVERTED', cardX + 8, statusY + 13.5);
    statusY += 25;
  }

  if (player.shield !== 'none') {
    const shieldLabels: Record<string, { name: string; color: string }> = {
      classic: { name: 'SHIELD', color: '#38BDF8' },
      flame: { name: 'FLAME SHIELD', color: '#F97316' },
      lightning: { name: 'BOLT SHIELD', color: '#FACC15' },
      bubble: { name: 'BUBBLE SHIELD', color: '#22D3EE' },
    };
    const sh = shieldLabels[player.shield];
    if (sh) {
      ctx.fillStyle = 'rgba(9, 13, 25, 0.8)';
      drawRoundedRect(ctx, cardX, statusY, 114, 18, 5);
      ctx.fill();
      ctx.strokeStyle = sh.color;
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, cardX, statusY, 114, 18, 5);
      ctx.stroke();
      ctx.fillStyle = sh.color;
      ctx.beginPath();
      ctx.arc(cardX + 10, statusY + 9, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(sh.name, cardX + 18, statusY + 12);
    }
  }

  // 2. TOP-RIGHT ZONE ACT + EMERALDS + PROGRESS + BOSS BAR
  if (showZoneCard) {
    const rW = compact ? 182 : 228;
    const rH = activeBoss ? 68 : 48;
    const rX = viewWidth - rW - pad;
    const rY = pad;

    ctx.fillStyle = 'rgba(9, 13, 25, 0.80)';
    drawRoundedRect(ctx, rX, rY, rW, rH, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, rX, rY, rW, rH, 10);
    ctx.stroke();

    // Zone + Act title
    const actBadge = playerLabel ? `${playerLabel} · ACT ${level.act}` : `ACT ${level.act}`;
    ctx.textAlign = 'left';
    ctx.font = `700 ${compact ? 10 : 11}px "Inter", sans-serif`;
    ctx.fillStyle = '#F8FAFC';
    const maxTitleChars = compact ? 16 : 20;
    const cleanName =
      level.name.length > maxTitleChars ? `${level.name.slice(0, maxTitleChars - 1)}…` : level.name;
    ctx.fillText(cleanName, rX + 10, rY + 16);

    ctx.textAlign = 'right';
    ctx.font = `800 9px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#38BDF8';
    ctx.fillText(actBadge, rX + rW - 10, rY + 15);

    // Progress Bar + Miniature Chaos/Super Emerald Gems
    const barX = rX + 10;
    const barY = rY + 25;
    const barW = rW - (compact ? 78 : 92);
    const totalPx = Math.max(1, (level.width - 12) * TILE_SIZE);
    const p1Prog = Math.min(1, Math.max(0, player.x / totalPx));

    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    drawRoundedRect(ctx, barX, barY, barW, 6, 3);
    ctx.fill();
    ctx.fillStyle = accentColor;
    drawRoundedRect(ctx, barX, barY, Math.max(4, barW * p1Prog), 6, 3);
    ctx.fill();

    if (partner) {
      const p2Prog = Math.min(1, Math.max(0, partner.x / totalPx));
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(barX + barW * p2Prog, barY + 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7 Emerald Diamonds
    const allChaos = chaosEmeralds.every(Boolean);
    const emList = allChaos ? SUPER_EMERALD_INFO : CHAOS_EMERALD_INFO;
    const gemStartX = rX + rW - 68;
    const gemY = rY + 28;
    emList.forEach((em, idx) => {
      const owned = allChaos ? superEmeralds[idx] : chaosEmeralds[idx];
      const gx = gemStartX + idx * 9;
      ctx.save();
      ctx.translate(gx, gemY);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = owned ? em.color : 'rgba(30, 41, 59, 0.7)';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.strokeStyle = owned ? '#FFFFFF' : 'rgba(100, 116, 139, 0.6)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(-3, -3, 6, 6);
      ctx.restore();
    });

    ctx.textAlign = 'left';
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`${Math.round(p1Prog * 100)}%`, rX + 10, rY + 41);

    // Boss HP readout inside panel if active
    if (activeBoss) {
      const hpRatio = Math.max(0, activeBoss.hp / Math.max(1, activeBoss.maxHp));
      ctx.fillStyle = '#FB7185';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.fillText(`BOSS HP ${activeBoss.hp}/${activeBoss.maxHp}`, rX + 10, rY + 55);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(rX + 10, rY + 59, rW - 20, 4);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(rX + 10, rY + 59, (rW - 20) * hpRatio, 4);
    }
  }

  // 3. BOTTOM-LEFT CHARACTER LIFE PLATE (shifts smoothly right of virtual joystick if active)
  const lifeW = compact ? 118 : 136;
  const lifeH = compact ? 28 : 32;
  const lifeX = hasTouchControls && !compact ? 142 : pad;
  const lifeY = viewHeight - lifeH - pad;

  ctx.fillStyle = 'rgba(9, 13, 25, 0.85)';
  drawRoundedRect(ctx, lifeX, lifeY, lifeW, lifeH, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, lifeX, lifeY, lifeW, lifeH, 8);
  ctx.stroke();

  // Mini Character Crest Emblem
  ctx.fillStyle = accentColor;
  drawRoundedRect(ctx, lifeX + 5, lifeY + 5, lifeH - 10, lifeH - 10, 5);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = `900 ${compact ? 11 : 12}px "Inter", sans-serif`;
  ctx.fillText(spec.name.charAt(0).toUpperCase(), lifeX + 5 + (lifeH - 10) / 2, lifeY + lifeH / 2 + 4);

  const dispName = player.isHyper
    ? spec.hyperName
    : player.isSuper
    ? spec.superName
    : spec.name;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FACC15';
  ctx.font = `800 ${compact ? 8 : 9}px "JetBrains Mono", monospace`;
  ctx.fillText(dispName.toUpperCase(), lifeX + lifeH + 2, lifeY + (compact ? 12 : 13));

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${compact ? 11 : 12}px "JetBrains Mono", monospace`;
  ctx.fillText(`× ${Math.max(0, player.lives)}`, lifeX + lifeH + 2, lifeY + (compact ? 23 : 26));

  ctx.restore();
}
