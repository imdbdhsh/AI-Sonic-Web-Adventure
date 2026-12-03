import { soundFX } from '../audio/soundEngine';
import {
  ControlInputState,
  GimmickObject,
  LevelData,
  ParticleFX,
  PlayerEntity,
  RuntimeGimmickState,
} from '../types/engine';

let gimmickParticleSeq = 100000;

function emitParticle(
  particles: ParticleFX[],
  type: ParticleFX['type'],
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  size: number = 5,
  life: number = 22,
  text?: string
) {
  if (particles.length > 260) particles.shift();
  particles.push({
    id: gimmickParticleSeq++,
    type,
    x,
    y,
    vx,
    vy,
    color,
    size,
    life,
    maxLife: life,
    text,
  });
}

export function spawnGimmicksFromLevel(level: LevelData): RuntimeGimmickState[] {
  const list: GimmickObject[] = level.gimmicks || [];
  return list.map((g) => {
    const segCount = Math.max(3, Math.min(12, g.segments ?? 6));
    const minDeg = g.minDeg ?? -135;
    const maxDeg = g.maxDeg ?? -45;
    const isWaterZone = g.type === 'water_zone';
    const waterBubbles: RuntimeGimmickState['waterBubbles'] = isWaterZone
      ? (() => {
          const bubbles: NonNullable<RuntimeGimmickState['waterBubbles']> = [];
          const count = Math.max(1, Math.floor(g.width / 150));
          const left = g.x - g.width / 2;
          const bottom = g.y + g.height / 2;
          const top = g.y - g.height / 2;
          const h = Math.max(32, g.height);
          for (let i = 0; i < count; i++) {
            const bx = left + ((i + 0.5) / count) * g.width;
            const by = bottom - 12 - ((i * 37) % Math.max(16, h - 20));
            bubbles.push({
              x: bx,
              y: Math.max(top + 10, by),
              radius: g.height >= 80 ? 9 : 5,
              phase: i * 1.4,
              big: g.height >= 80,
              respawnTimer: 0,
            });
          }
          return bubbles;
        })()
      : undefined;

    return {
      id: g.id,
      type: g.type,
      x: g.x,
      y: g.y,
      width: g.width,
      height: g.height,
      rotationDeg: g.rotationDeg || 0,
      tiltAngle: 0,
      tiltAngularVel: 0,
      barrelOffsetY: 0,
      barrelPhase: 0,
      barrelPushEnergy: 0,
      cannonAngleDeg: g.autoSweep ? (minDeg + maxDeg) * 0.5 : (g.rotationDeg || 0) - 90,
      cannonSweepDir: 1,
      cannonCooldown: 0,
      pulleyPos: 0,
      pulleyDir: 1,
      mushroomSquash: 0,
      collapseTriggered: false,
      collapseTimer: 0,
      collapseRespawnTimer: 0,
      collapsedSegments: new Array(segCount).fill(0),
      triggerFlash: 0,
      waterBubbles,
      config: g,
    };
  });
}

export function updateGimmicksWorld(
  gimmicks: RuntimeGimmickState[],
  players: PlayerEntity[],
  particles: ParticleFX[]
) {
  for (const g of gimmicks) {
    if (g.triggerFlash > 0) g.triggerFlash--;
    if (g.cannonCooldown > 0) g.cannonCooldown--;
    if (g.mushroomSquash > 0) g.mushroomSquash = Math.max(0, g.mushroomSquash - 0.08);

    if (g.type === 'collapsing_ledge') {
      const segs = g.collapsedSegments;
      const delay = g.config.collapseDelayFrames ?? 18;
      const respawn = g.config.respawnFrames ?? 220;

      if (g.collapseTriggered) {
        g.collapseTimer++;
        const segW = g.width / segs.length;
        for (let i = 0; i < segs.length; i++) {
          const triggerAt = delay + i * 4;
          if (g.collapseTimer >= triggerAt) {
            if (segs[i] === 0) {
              soundFX.playCrumble();
              const sx = g.x - g.width / 2 + (i + 0.5) * segW;
              emitParticle(particles, 'brick_debris', sx, g.y, (Math.random() - 0.5) * 2, 1.5, '#92400E', 6, 26);
            }
            segs[i] += 4.5 + (g.collapseTimer - triggerAt) * 0.25;
          }
        }
        if (g.collapseTimer > delay + segs.length * 4 + 30) {
          g.collapseRespawnTimer++;
          if (g.collapseRespawnTimer >= respawn) {
            g.collapseTriggered = false;
            g.collapseTimer = 0;
            g.collapseRespawnTimer = 0;
            for (let i = 0; i < segs.length; i++) segs[i] = 0;
          }
        }
      }
    } else if (g.type === 'seesaw') {
      // Springy return toward neutral when no player stands on it
      g.tiltAngle *= 0.965;
      g.tiltAngularVel *= 0.85;
    } else if (g.type === 'spinning_barrel') {
      const spd = g.config.speed ?? 0.055;
      const amp = g.config.amplitude ?? 46;
      g.barrelPhase += spd;
      g.barrelPushEnergy *= 0.95;
      const effectiveAmp = amp + Math.abs(g.barrelPushEnergy) * 32;
      g.barrelOffsetY = Math.sin(g.barrelPhase) * effectiveAmp;
    } else if (g.type === 'launch_cannon') {
      if (g.config.autoSweep !== false) {
        const minDeg = g.config.minDeg ?? -135;
        const maxDeg = g.config.maxDeg ?? -45;
        const sweepSpd = g.config.speed ?? 1.4;
        g.cannonAngleDeg += sweepSpd * g.cannonSweepDir;
        if (g.cannonAngleDeg >= maxDeg) {
          g.cannonAngleDeg = maxDeg;
          g.cannonSweepDir = -1;
        } else if (g.cannonAngleDeg <= minDeg) {
          g.cannonAngleDeg = minDeg;
          g.cannonSweepDir = 1;
        }
      }
    } else if (g.type === 'pulley_handle') {
      const grabbed = players.some((p) => p.grabbedGimmickId === g.id);
      if (!grabbed && g.pulleyPos > 0) {
        g.pulleyPos = Math.max(0, g.pulleyPos - 0.015);
      }
    } else if (g.type === 'water_zone' && g.waterBubbles) {
      const topY = g.y - g.height / 2;
      const bottomY = g.y + g.height / 2;
      const leftX = g.x - g.width / 2;
      const curVx = g.config.waterCurrentVx ?? 0;
      const count = g.waterBubbles.length;
      for (let i = 0; i < count; i++) {
        const b = g.waterBubbles[i];
        if (b.respawnTimer > 0) {
          b.respawnTimer--;
          if (b.respawnTimer === 0) {
            b.x = leftX + ((i + 0.5) / count) * g.width + (Math.random() - 0.5) * 18;
            b.y = bottomY - 10;
            b.radius = g.height >= 80 ? 9 : 5;
            b.big = g.height >= 80;
          }
          continue;
        }
        b.phase += 0.14;
        b.y -= b.big ? 0.85 : 1.15;
        b.x += Math.sin(b.phase) * 0.45 + curVx * 0.25;
        if (b.x < leftX + 10) b.x = leftX + g.width - 12;
        if (b.x > leftX + g.width - 10) b.x = leftX + 12;
        if (b.y <= topY + 6) {
          b.respawnTimer = b.big ? 45 : 20;
        }
      }
    }
  }
}

export interface GimmickPlayerResult {
  handledFullStep: boolean;
  drowned: boolean;
}

/**
 * Handles player physics & interactions with all 8 Classic Sonic Gimmicks.
 */
export function interactPlayerWithGimmicks(
  player: PlayerEntity,
  input: ControlInputState,
  gimmicks: RuntimeGimmickState[],
  particles: ParticleFX[]
): GimmickPlayerResult {
  if ((player.gimmickCooldown ?? 0) > 0) {
    player.gimmickCooldown = (player.gimmickCooldown ?? 0) - 1;
  }

  // 1. Check active grabbed gimmick (Launch Cannon or Pulley Handle)
  if (player.grabbedGimmickId) {
    const grabbed = gimmicks.find((g) => g.id === player.grabbedGimmickId);
    if (!grabbed) {
      player.grabbedGimmickId = null;
    } else if (grabbed.type === 'launch_cannon') {
      player.x = grabbed.x;
      player.y = grabbed.y;
      player.vx = 0;
      player.vy = 0;
      player.gsp = 0;
      player.onGround = false;
      player.state = 'roll';

      // Manual aim override if autoSweep disabled
      if (grabbed.config.autoSweep === false) {
        if (input.left || input.up) grabbed.cannonAngleDeg -= 2.2;
        if (input.right || input.down) grabbed.cannonAngleDeg += 2.2;
      }

      if (input.jumpJustPressed || input.specialJustPressed) {
        const power = grabbed.config.power ?? 14.8;
        const rad = (grabbed.cannonAngleDeg * Math.PI) / 180;
        player.vx = Math.cos(rad) * power;
        player.vy = Math.sin(rad) * power;
        player.gsp = player.vx;
        player.facing = player.vx >= 0 ? 1 : -1;
        player.state = 'roll';
        player.grabbedGimmickId = null;
        player.gimmickCooldown = 20;
        grabbed.cannonCooldown = 22;
        grabbed.triggerFlash = 14;
        soundFX.playCannonFire();
        for (let i = 0; i < 8; i++) {
          emitParticle(
            particles,
            'smoke',
            grabbed.x + Math.cos(rad) * 18,
            grabbed.y + Math.sin(rad) * 18,
            Math.cos(rad + (Math.random() - 0.5) * 0.6) * (3 + Math.random() * 3),
            Math.sin(rad + (Math.random() - 0.5) * 0.6) * (3 + Math.random() * 3),
            i % 2 === 0 ? '#F97316' : '#E2E8F0',
            7,
            22
          );
        }
      }
      return { handledFullStep: true, drowned: false };
    } else if (grabbed.type === 'pulley_handle') {
      const length = Math.max(48, grabbed.config.length ?? 220);
      const speed = grabbed.config.speed ?? 6.2;
      const rad = (grabbed.rotationDeg * Math.PI) / 180;
      const dirX = Math.cos(rad);
      const dirY = Math.sin(rad);

      grabbed.pulleyPos = Math.min(1, grabbed.pulleyPos + speed / length);
      const hx = grabbed.x + dirX * (grabbed.pulleyPos * length);
      const hy = grabbed.y + dirY * (grabbed.pulleyPos * length);

      player.x = hx;
      player.y = hy + 20;
      player.vx = dirX * speed;
      player.vy = dirY * speed;
      player.gsp = speed * (dirX >= 0 ? 1 : -1);
      player.facing = dirX >= 0 ? 1 : -1;
      player.onGround = false;
      player.state = 'jump';
      soundFX.playPulleyZip();

      if (Math.random() < 0.45) {
        emitParticle(particles, 'sparkle', hx, hy, -dirX * 1.5, -1, '#FACC15', 4, 12);
      }

      if (input.jumpJustPressed || grabbed.pulleyPos >= 1) {
        player.grabbedGimmickId = null;
        player.gimmickCooldown = 18;
        player.vx = dirX * Math.max(speed, 7.2);
        player.vy = input.jumpJustPressed ? -6.2 : dirY * speed - 2.2;
        player.gsp = player.vx;
        player.state = input.jumpJustPressed ? 'jump' : 'roll';
        if (input.jumpJustPressed) soundFX.playJump();
      }
      return { handledFullStep: true, drowned: false };
    }
  }

  // 2. Water Zone Detection, Hydroplaning Surface Skim & 30Hz Oxygen Countdown
  let activeWater: RuntimeGimmickState | null = null;
  let hydroplaningWater: RuntimeGimmickState | null = null;

  for (const g of gimmicks) {
    if (g.type !== 'water_zone') continue;
    const hw = g.width / 2;
    const hh = g.height / 2;
    const waterTopY = g.y - hh;
    const waterBottomY = g.y + hh;
    if (player.x >= g.x - hw && player.x <= g.x + hw) {
      // Classic Sonic 3 Hydroplaning: fast speed across water surface skims on top!
      const feetY = player.y + 15;
      const canSkim =
        !input.down &&
        (player.gravityDir ?? 1) === 1 &&
        (Math.abs(player.vx) >= 7.8 || Math.abs(player.gsp) >= 7.8 || player.isSuper) &&
        feetY >= waterTopY - 4 &&
        feetY <= waterTopY + 12 &&
        player.vy >= -1.2 &&
        player.vy <= 3.6 &&
        !player.inWater;
      if (canSkim) {
        hydroplaningWater = g;
        break;
      }
      if (player.y + 4 >= waterTopY && player.y - 8 <= waterBottomY) {
        activeWater = g;
        break;
      }
    }
  }

  if (hydroplaningWater) {
    const waterTopY = hydroplaningWater.y - hydroplaningWater.height / 2;
    player.y = waterTopY - 15;
    player.vy = 0;
    player.groundAngle = 0;
    player.surfaceNormalX = 0;
    player.surfaceNormalY = -1;
    player.onGround = true;
    player.onCurveSurface = false;
    player.inWater = false;
    player.breathTimer = Math.max(300, (hydroplaningWater.config.breatheTimeSec ?? 30) * 30);
    player.maxBreathFrames = player.breathTimer;
    player.drownWarnStep = 6;
    if (Math.random() < 0.75) {
      emitParticle(
        particles,
        'sparkle',
        player.x - player.facing * 8,
        waterTopY,
        -player.facing * (1.5 + Math.random() * 2.2),
        -1.6 - Math.random() * 1.8,
        '#E0F2FE',
        5,
        14
      );
    }
  }

  const wasInWater = Boolean(player.inWater);
  const isInWater = Boolean(activeWater);
  player.inWater = isInWater;

  if (isInWater && activeWater) {
    const waterTopY = activeWater.y - activeWater.height / 2;
    const breatheMax = Math.max(150, (activeWater.config.breatheTimeSec ?? 30) * 30);
    player.maxBreathFrames = breatheMax;

    if (!wasInWater) {
      player.breathTimer = breatheMax;
      player.drownWarnStep = 6;
      soundFX.playWaterSplash(true);
      player.vx *= 0.72;
      player.gsp *= 0.72;
      player.vy *= 0.48;
      for (let i = 0; i < 10; i++) {
        emitParticle(
          particles,
          'sparkle',
          player.x + (Math.random() - 0.5) * 22,
          waterTopY,
          (Math.random() - 0.5) * 3.8,
          -2.4 - Math.random() * 2.6,
          i % 2 === 0 ? '#E0F2FE' : '#67E8F9',
          5,
          20
        );
      }
    }

    // Optional underwater water current drift (applied via velocity so walls still block cleanly!)
    const currentVx = activeWater.config.waterCurrentVx ?? 0;
    if (Math.abs(currentVx) > 0.01) {
      player.vx += currentVx * 0.085;
      if (player.onGround) {
        player.gsp += currentVx * 0.065;
      }
    }

    // Check breathable Big Air Bubbles inside this pool
    if (activeWater.waterBubbles) {
      for (const b of activeWater.waterBubbles) {
        if (b.respawnTimer > 0 || !b.big) continue;
        if (Math.hypot(player.x - b.x, player.y - b.y) <= b.radius + 15) {
          b.respawnTimer = 75;
          player.breathTimer = breatheMax;
          player.drownWarnStep = 6;
          soundFX.playWaterSplash(false);
          emitParticle(particles, 'score_popup', b.x, b.y - 10, 0, -1.0, '#BAE6FD', 11, 28, 'AIR!');
          for (let s = 0; s < 6; s++) {
            const ang = (s / 6) * Math.PI * 2;
            emitParticle(
              particles,
              'sparkle',
              b.x,
              b.y,
              Math.cos(ang) * 2.4,
              Math.sin(ang) * 2.4 - 0.6,
              '#E0F2FE',
              4,
              18
            );
          }
          break;
        }
      }
    }

    // Head submersion check: oxygen drains ONLY when the player's head is underwater!
    const headUnderWater = player.y - 6 >= waterTopY;
    if (!headUnderWater || player.shield === 'bubble' || player.isSuper || player.isHyper) {
      player.breathTimer = breatheMax;
      player.drownWarnStep = 6;
    } else {
      player.breathTimer = Math.max(0, (player.breathTimer ?? breatheMax) - 1);
      if (Math.random() < 0.04) {
        emitParticle(particles, 'sparkle', player.x + player.facing * 4, player.y - 10, (Math.random() - 0.5) * 0.4, -1.6, '#E0F2FE', 4, 28);
      }

      const secLeft = Math.ceil((player.breathTimer ?? 0) / 30);
      if (secLeft <= 5 && secLeft >= 1 && (player.drownWarnStep ?? 6) > secLeft) {
        player.drownWarnStep = secLeft;
        soundFX.playDrownWarn(secLeft);
        emitParticle(particles, 'score_popup', player.x, player.y - 24, 0, -0.9, '#38BDF8', 12, 34, String(secLeft));
      }

      if ((player.breathTimer ?? 1) <= 0) {
        soundFX.playDrown();
        player.breathTimer = breatheMax;
        player.drownWarnStep = 6;
        return { handledFullStep: false, drowned: true };
      }
    }
  } else if (wasInWater) {
    // Exiting water!
    soundFX.playWaterSplash(false);
    player.breathTimer = player.maxBreathFrames ?? 900;
    player.drownWarnStep = 6;
    if (player.vy < -2) {
      player.vy *= 1.18; // Classic Sonic surface exit boost
    }
    for (let i = 0; i < 8; i++) {
      emitParticle(
        particles,
        'sparkle',
        player.x + (Math.random() - 0.5) * 18,
        player.y + 8,
        (Math.random() - 0.5) * 3.4,
        -2.4 - Math.random() * 2.2,
        '#BAE6FD',
        4,
        18
      );
    }
  }

  // 3. Solid / Interactive World Gimmicks
  const halfH = 15;
  for (const g of gimmicks) {
    if (g.type === 'water_zone') continue;

    if (g.type === 'collapsing_ledge') {
      const segs = g.collapsedSegments;
      const segW = g.width / segs.length;
      const leftX = g.x - g.width / 2;
      if (player.x >= leftX - 8 && player.x <= leftX + g.width + 8) {
        const segIdx = Math.max(0, Math.min(segs.length - 1, Math.floor((player.x - leftX) / segW)));
        if (segs[segIdx] < 12) {
          const surfaceY = g.y - g.height / 2;
          const footY = player.y + halfH;
          if (player.vy >= -0.4 && footY >= surfaceY - 6 && footY <= surfaceY + 14) {
            player.y = surfaceY - halfH;
            player.vy = 0;
            player.onGround = true;
            player.groundAngle = 0;
            g.collapseTriggered = true;
          }
        }
      }
    } else if (g.type === 'seesaw') {
      const halfW = g.width / 2;
      const dx = player.x - g.x;
      if (Math.abs(dx) <= halfW + 8) {
        const plankY = g.y + Math.tan(g.tiltAngle) * dx;
        const footY = player.y + halfH;
        if (player.vy >= -0.4 && footY >= plankY - 8 && footY <= plankY + 16) {
          const prevAirVy = player.onGround ? 0 : player.vy;
          const normPos = Math.max(-1, Math.min(1, dx / halfW));
          const targetTilt = normPos * 0.36;
          g.tiltAngle += (targetTilt - g.tiltAngle) * 0.25;

          player.y = g.y + Math.tan(g.tiltAngle) * dx - halfH;
          player.groundAngle = g.tiltAngle;
          player.onGround = true;

          // Heavy slam on one side launches player skyward (or catapult recoil!)
          if (prevAirVy > 5.2 && Math.abs(normPos) > 0.35) {
            const launchPow = Math.max(g.config.power ?? 12.6, prevAirVy * 1.15);
            player.vy = -launchPow;
            player.onGround = false;
            player.state = 'spring';
            g.tiltAngle = -Math.sign(normPos) * 0.34;
            g.triggerFlash = 12;
            soundFX.playGimmickBounce(1.1);
            emitParticle(particles, 'pop', player.x, player.y + 12, 0, 0, '#FACC15', 14, 16);
          }
        }
      }
    } else if (g.type === 'spinning_barrel') {
      const bx = g.x;
      const by = g.y + g.barrelOffsetY;
      const bw = g.width / 2;
      const bh = g.height / 2;
      const footY = player.y + halfH;

      // Top standable surface
      if (Math.abs(player.x - bx) <= bw + 6 && player.vy >= -1 && footY >= by - bh - 8 && footY <= by - bh + 16) {
        player.y = by - bh - halfH;
        player.vy = 0;
        player.onGround = true;
        player.groundAngle = 0;
        // Authentic Carnival Night Up/Down drive!
        if (input.down) g.barrelPushEnergy = Math.min(1.5, g.barrelPushEnergy + 0.08);
        else if (input.up) g.barrelPushEnergy = Math.max(-1.5, g.barrelPushEnergy - 0.08);
      } else if (Math.abs(player.x - bx) < bw + 10 && Math.abs(player.y - by) < bh + 12) {
        // Side / bottom solid cylinder blocking
        const ox = bw + 10 - Math.abs(player.x - bx);
        const oy = bh + 12 - Math.abs(player.y - by);
        if (ox < oy) {
          player.x += player.x < bx ? -ox : ox;
          player.vx = 0;
          player.gsp = 0;
        } else if (player.y > by) {
          player.y = by + bh + 12;
          player.vy = Math.max(0, player.vy);
        }
      }
    } else if (g.type === 'launch_cannon') {
      if ((player.gimmickCooldown ?? 0) === 0 && g.cannonCooldown === 0) {
        if (Math.hypot(player.x - g.x, player.y - g.y) < Math.max(22, g.width * 0.55)) {
          player.grabbedGimmickId = g.id;
          g.triggerFlash = 10;
          return { handledFullStep: true, drowned: false };
        }
      }
    } else if (g.type === 'pulley_handle') {
      if ((player.gimmickCooldown ?? 0) === 0 && g.pulleyPos < 0.85) {
        const length = Math.max(48, g.config.length ?? 220);
        const rad = (g.rotationDeg * Math.PI) / 180;
        const hx = g.x + Math.cos(rad) * (g.pulleyPos * length);
        const hy = g.y + Math.sin(rad) * (g.pulleyPos * length) + 14;
        if (Math.hypot(player.x - hx, player.y - hy) < 26) {
          player.grabbedGimmickId = g.id;
          soundFX.playPulleyZip();
          return { handledFullStep: true, drowned: false };
        }
      }
    } else if (g.type === 'bouncy_mushroom') {
      const dx = player.x - g.x;
      const dy = player.y - g.y;
      const rot = (g.rotationDeg * Math.PI) / 180;
      const cosR = Math.cos(-rot);
      const sinR = Math.sin(-rot);
      const lx = dx * cosR - dy * sinR;
      const ly = dx * sinR + dy * cosR;
      const rw = g.width / 2 + 8;
      const rh = g.height / 2 + 12;
      if (Math.abs(lx) <= rw && Math.abs(ly) <= rh && ly <= 8) {
        const nx = Math.sin(rot);
        const ny = -Math.cos(rot);
        const impact = -(player.vx * nx + player.vy * ny);
        if (impact > -1.5) {
          const bouncePow = Math.max(g.config.power ?? 13.4, impact * 1.18);
          if (Math.abs(nx) < 0.15) {
            player.vy = -bouncePow;
          } else {
            player.vx = nx * bouncePow;
            player.vy = ny * bouncePow;
            player.gsp = player.vx;
          }
          player.onGround = false;
          player.state = 'spring';
          g.mushroomSquash = 1.0;
          g.triggerFlash = 10;
          soundFX.playGimmickBounce(bouncePow / 12.5);
          emitParticle(particles, 'pop', g.x, g.y - 8, 0, -1, '#F472B6', 14, 16);
        }
      }
    } else if (g.type === 'gravity_flip') {
      if ((player.gimmickCooldown ?? 0) === 0) {
        if (Math.abs(player.x - g.x) <= g.width / 2 + 6 && Math.abs(player.y - g.y) <= g.height / 2 + 6) {
          const curDir = player.gravityDir ?? 1;
          const target = g.config.gravityDir === 1 || g.config.gravityDir === -1
            ? g.config.gravityDir
            : (curDir === 1 ? -1 : 1);
          if (target !== curDir) {
            player.gravityDir = target;
            player.onGround = false;
            player.gimmickCooldown = 28;
            g.triggerFlash = 16;
            soundFX.playGravityFlip();
            for (let i = 0; i < 8; i++) {
              emitParticle(
                particles,
                'sparkle',
                player.x + (Math.random() - 0.5) * 20,
                player.y + (Math.random() - 0.5) * 20,
                (Math.random() - 0.5) * 3,
                target * -2.5,
                target === -1 ? '#A855F7' : '#22D3EE',
                5,
                20
              );
            }
          }
        }
      }
    }
  }

  return { handledFullStep: false, drowned: false };
}
