import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Edit3,
  Gamepad2,
  Maximize2,
  Minimize2,
  Settings,
  Smartphone,
  Sparkles,
  Undo2,
  Zap,
} from 'lucide-react';
import { soundFX } from '../audio/soundEngine';
import {
  CHAOS_EMERALD_INFO,
  CHARACTER_SPECS,
  SUPER_EMERALD_INFO,
} from '../data/presets';
import {
  CharacterId,
  SpecialStageData,
  SpecialTileType,
  VisualQuality,
} from '../types/engine';
import { VirtualControlsOverlay } from './VirtualControlsOverlay';

interface SpecialStageStudioProps {
  specialStages: SpecialStageData[];
  activeStageNumber: number; // 1 to 7
  chaosEmeralds: boolean[]; // length 7
  superEmeralds: boolean[]; // length 7
  activeCharacter: CharacterId;
  noCheatsMode?: boolean;
  returnLabel?: string;
  onSelectStageNumber: (n: number) => void;
  onEarnEmerald: (stageIndex: number) => void;
  onToggleAllEmeralds: () => void;
  onReturnToZone: () => void;
  onOpenSpecialEditor?: () => void;
  isFullscreen?: boolean;
  onEnterFullscreen?: () => void;
  onExitFullscreen?: () => void;
  targetFps?: 30 | 60;
  sfxEnabled?: boolean;
  gameSpeed?: 1 | 1.2;
  visualQuality?: VisualQuality;
  crispPixels?: boolean;
  onChangeGameSpeed?: (spd: 1 | 1.2) => void;
  onOpenSettings?: () => void;
}

const S1_TILE_SIZE = 28;

export const SpecialStageStudio: React.FC<SpecialStageStudioProps> = ({
  specialStages,
  activeStageNumber,
  chaosEmeralds,
  superEmeralds,
  activeCharacter,
  noCheatsMode = false,
  returnLabel = 'Return to Checkpoint',
  onSelectStageNumber,
  onEarnEmerald,
  onToggleAllEmeralds,
  onReturnToZone,
  onOpenSpecialEditor,
  isFullscreen: controlledFullscreen,
  onEnterFullscreen,
  onExitFullscreen,
  targetFps = 60,
  gameSpeed = 1,
  visualQuality = 'normal',
  crispPixels = false,
  onChangeGameSpeed,
  onOpenSettings,
}) => {
  const stageData =
    specialStages.find((s) => s.stageNumber === activeStageNumber) ||
    specialStages[0];

  const allChaosCollected = chaosEmeralds.every(Boolean);
  const allSuperCollected = superEmeralds.every(Boolean);
  const activeEmeraldInfo = allChaosCollected
    ? SUPER_EMERALD_INFO[stageData.stageNumber - 1]
    : CHAOS_EMERALD_INFO[stageData.stageNumber - 1];

  const activeEmeraldInfoRef = useRef(activeEmeraldInfo);
  activeEmeraldInfoRef.current = activeEmeraldInfo;
  const onEarnEmeraldRef = useRef(onEarnEmerald);
  onEarnEmeraldRef.current = onEarnEmerald;
  const targetFpsRef = useRef<30 | 60>(targetFps);
  targetFpsRef.current = targetFps;
  const gameSpeedRef = useRef<1 | 1.2>(gameSpeed);
  gameSpeedRef.current = gameSpeed;
  const visualQualityRef = useRef<VisualQuality>(visualQuality);
  visualQualityRef.current = visualQuality;
  const crispPixelsRef = useRef<boolean>(crispPixels);
  crispPixelsRef.current = crispPixels;

  const [localFullscreen, setLocalFullscreen] = useState(false);
  const isFullscreen =
    controlledFullscreen !== undefined ? controlledFullscreen : localFullscreen;
  const [showTouchControls, setShowTouchControls] = useState<boolean>(true);
  const [runKey, setRunKey] = useState(0);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'playing' | 'won' | 'failed';
    message: string;
    rings: number;
  }>({
    type: 'playing',
    message: `Collect the ${activeEmeraldInfo.name}!`,
    rings: 0,
  });

  const playCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<{ left: boolean; right: boolean; up: boolean; down: boolean }>({
    left: false,
    right: false,
    up: false,
    down: false,
  });
  const jumpJustPressedRef = useRef<boolean>(false);
  const prevPadRef = useRef<{ jump: boolean }>({ jump: false });

  useEffect(() => {
    const resetAllInputs = () => {
      keysRef.current.clear();
      touchInputRef.current = { left: false, right: false, up: false, down: false };
      jumpJustPressedRef.current = false;
      prevPadRef.current = { jump: false };
    };

    const isTextTypingElement = (el: Element | null): boolean => {
      if (!el) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const type = (el as HTMLInputElement).type?.toLowerCase() || 'text';
        return !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(type);
      }
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (isTextTypingElement(active)) return;

      if (
        [
          'Space',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Enter',
        ].includes(e.code)
      ) {
        e.preventDefault();
        if (
          active &&
          (active.tagName === 'SELECT' ||
            active.tagName === 'BUTTON' ||
            active.tagName === 'INPUT')
        ) {
          (active as HTMLElement).blur();
        }
      }
      if (!keysRef.current.has(e.code)) {
        if (
          e.code === 'Space' ||
          e.code === 'KeyJ' ||
          e.code === 'KeyZ' ||
          e.code === 'Enter'
        ) {
          jumpJustPressedRef.current = true;
        }
      }
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onVisibilityChange = () => {
      if (document.hidden) resetAllInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', resetAllInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('fullscreenchange', resetAllInputs);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', resetAllInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('fullscreenchange', resetAllInputs);
      resetAllInputs();
    };
  }, []);

  // Automatically warp back when Special Stage ends
  useEffect(() => {
    if (statusBanner.type === 'playing') return;
    const timer = window.setTimeout(() => {
      onReturnToZone();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [statusBanner.type, onReturnToZone]);

  const resetForStageChange = useCallback(() => {
    setRunKey((k) => k + 1);
  }, []);

  const pollSpecialGamepad = () => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0] || pads[1] || pads[2] || pads[3] || null;
    if (!pad) {
      prevPadRef.current = { jump: false };
      return { left: false, right: false };
    }

    const left = Boolean(pad.axes[0] < -0.38 || pad.buttons[14]?.pressed);
    const right = Boolean(pad.axes[0] > 0.38 || pad.buttons[15]?.pressed);
    const jump = Boolean(
      pad.buttons[0]?.pressed ||
        pad.buttons[1]?.pressed ||
        pad.buttons[2]?.pressed
    );

    if (jump && !prevPadRef.current.jump) {
      jumpJustPressedRef.current = true;
    }

    prevPadRef.current = { jump };
    return { left, right };
  };

  // Sonic 1 360° Rotating Maze Special Stage Loop
  useEffect(() => {
    touchInputRef.current = { left: false, right: false, up: false, down: false };
    jumpJustPressedRef.current = false;

    let animId = 0;
    let tick = 0;
    const PHYSICS_STEP_MS = 1000 / 30;
    let lastFrameTime: number | null = null;
    let lastRenderTime = 0;
    let physicsAccumulator = 0;
    let hasRenderedFirstFrame = false;
    const spec = CHARACTER_SPECS[activeCharacter];
    const emeraldInfo = activeEmeraldInfoRef.current;

    const grid = stageData.s1Grid.map((r) => [...r]);
    const blockColors = stageData.s1BlockColors || {};
    const rows = stageData.s1Height;
    const cols = stageData.s1Width;

    let startX = 2.5 * S1_TILE_SIZE;
    let startY = 2.5 * S1_TILE_SIZE;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] === SpecialTileType.PLAYER_START) {
          startX = (c + 0.5) * S1_TILE_SIZE;
          startY = (r + 0.5) * S1_TILE_SIZE;
        }
      }
    }

    let px = startX;
    let py = startY;
    let vx = 0;
    let vy = 0;
    let mazeAngle = 0;
    let rotDir = 1;
    let rotSpeed = 0.011;
    let rings = 0;
    let groundCoyoteTimer = 0;
    let jumpBufferTimer = 0;
    let finished: 'playing' | 'won' | 'failed' = 'playing';

    setStatusBanner({
      type: 'playing',
      message: `Navigate the Rotating Maze! Break Crystal Gems to grab the ${emeraldInfo.name} — avoid GOAL spheres!`,
      rings: 0,
    });

    const stepS1 = () => {
      tick++;
      const canvas = playCanvasRef.current;
      if (canvas && finished === 'playing') {
        const padState = pollSpecialGamepad();
        mazeAngle += rotSpeed * rotDir;
        if (groundCoyoteTimer > 0) groundCoyoteTimer--;
        if (jumpBufferTimer > 0) jumpBufferTimer--;

        const gScreenY = 0.22;
        const k = keysRef.current;
        const t = touchInputRef.current;
        let moveScreenX = 0;
        if (k.has('KeyA') || k.has('ArrowLeft') || t.left || padState.left) {
          moveScreenX -= 0.25;
        }
        if (k.has('KeyD') || k.has('ArrowRight') || t.right || padState.right) {
          moveScreenX += 0.25;
        }

        if (jumpJustPressedRef.current) {
          jumpJustPressedRef.current = false;
          jumpBufferTimer = 6;
        }

        if (jumpBufferTimer > 0 && groundCoyoteTimer > 0) {
          jumpBufferTimer = 0;
          groundCoyoteTimer = 0;
          vx += Math.sin(mazeAngle) * -6.2;
          vy += Math.cos(mazeAngle) * -6.2;
          soundFX.playJump();
        }

        const cosA = Math.cos(mazeAngle);
        const sinA = Math.sin(mazeAngle);
        const ax = moveScreenX * cosA + gScreenY * sinA;
        const ay = -moveScreenX * sinA + gScreenY * cosA;

        vx = (vx + ax) * 0.985;
        vy = (vy + ay) * 0.985;
        const spd = Math.hypot(vx, vy);
        if (spd > 6.5) {
          vx = (vx / spd) * 6.5;
          vy = (vy / spd) * 6.5;
        }

        px += vx;
        py += vy;

        const gravDirX = sinA;
        const gravDirY = cosA;

        const rad = 9;
        const minC = Math.max(0, Math.floor((px - rad) / S1_TILE_SIZE));
        const maxC = Math.min(cols - 1, Math.floor((px + rad) / S1_TILE_SIZE));
        const minR = Math.max(0, Math.floor((py - rad) / S1_TILE_SIZE));
        const maxR = Math.min(rows - 1, Math.floor((py + rad) / S1_TILE_SIZE));

        for (let r = minR; r <= maxR; r++) {
          for (let c = minC; c <= maxC; c++) {
            const tile = grid[r][c] as SpecialTileType;
            if (
              tile === SpecialTileType.EMPTY ||
              tile === SpecialTileType.PLAYER_START
            )
              continue;

            const cx = (c + 0.5) * S1_TILE_SIZE;
            const cy = (r + 0.5) * S1_TILE_SIZE;
            const dx = px - cx;
            const dy = py - cy;

            if (tile === SpecialTileType.RING) {
              grid[r][c] = SpecialTileType.EMPTY;
              rings++;
              soundFX.playRing();
              setStatusBanner((prev) => ({ ...prev, rings }));
            } else if (tile === SpecialTileType.CHAOS_EMERALD) {
              grid[r][c] = SpecialTileType.EMPTY;
              finished = 'won';
              soundFX.playGoalPost();
              onEarnEmeraldRef.current(stageData.stageNumber - 1);
              setStatusBanner({
                type: 'won',
                message: `GOT AN EMERALD! You earned the ${emeraldInfo.name}!`,
                rings,
              });
            } else if (tile === SpecialTileType.GOAL_EXIT) {
              finished = 'failed';
              soundFX.playSpring(false);
              setStatusBanner({
                type: 'failed',
                message: 'Touched a GOAL Sphere — Returning!',
                rings,
              });
            } else if (tile === SpecialTileType.REVERSE_ROT) {
              rotDir *= -1;
              vx = -vx * 1.1;
              vy = -vy * 1.1;
              px += Math.sign(dx || 1) * 4;
              py += Math.sign(dy || 1) * 4;
              soundFX.playSpring(false);
            } else if (tile === SpecialTileType.SPEED_UP) {
              rotSpeed = rotSpeed > 0.015 ? 0.011 : 0.022;
              vx = -vx * 1.1;
              vy = -vy * 1.1;
              soundFX.playSpring(true);
            } else if (tile === SpecialTileType.BUMPER) {
              const dist = Math.max(1, Math.hypot(dx, dy));
              vx = (dx / dist) * 5.8;
              vy = (dy / dist) * 5.8;
              px = cx + (dx / dist) * (S1_TILE_SIZE * 0.75);
              py = cy + (dy / dist) * (S1_TILE_SIZE * 0.75);
              soundFX.playSpring(true);
            } else if (
              tile === SpecialTileType.WALL_BLUE ||
              tile === SpecialTileType.WALL_YELLOW ||
              tile === SpecialTileType.WALL_PINK ||
              tile === SpecialTileType.GEM_BREAKABLE
            ) {
              if (tile === SpecialTileType.GEM_BREAKABLE) {
                grid[r][c] = SpecialTileType.EMPTY;
                soundFX.playPop();
              }
              let nx = 0;
              let ny = 0;
              if (Math.abs(dx) > Math.abs(dy)) {
                nx = Math.sign(dx || 1);
                px = cx + nx * (S1_TILE_SIZE * 0.5 + rad);
                vx = -vx * 0.65;
              } else {
                ny = Math.sign(dy || 1);
                py = cy + ny * (S1_TILE_SIZE * 0.5 + rad);
                vy = -vy * 0.65;
              }
              const dotWithUp = -(nx * gravDirX + ny * gravDirY);
              if (dotWithUp > 0.25) {
                groundCoyoteTimer = 10;
              }
            }
          }
        }
      }
    };

    let prevPx = px;
    let prevPy = py;
    let prevMazeAngle = mazeAngle;
    let prevTick = 0;

    const renderS1 = (rPx: number, rPy: number, rMazeAngle: number, rTick: number) => {
      const canvas2 = playCanvasRef.current;
      if (!canvas2) return;
      const ctx = canvas2.getContext('2d');
      if (!ctx) return;

      const w = canvas2.width;
      const h = canvas2.height;
      const vq = visualQualityRef.current;
      ctx.imageSmoothingEnabled = !crispPixelsRef.current;

      const hueShift = (rTick * 0.8) % 360;
      ctx.fillStyle = `hsl(${hueShift}, 55%, 14%)`;
      ctx.fillRect(0, 0, w, h);

      if (vq !== 'low') {
        ctx.strokeStyle = `hsla(${(hueShift + 60) % 360}, 70%, 50%, 0.16)`;
        ctx.lineWidth = 2;
        for (let gx = (rTick % 48) - 48; gx < w + 48; gx += 48) {
          for (let gy = (rTick % 48) - 48; gy < h + 48; gy += 48) {
            ctx.strokeRect(gx, gy, 24, 24);
          }
        }
      }

      if (vq === 'fancy') {
        const glowGrad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.6);
        glowGrad.addColorStop(0, `hsla(${(hueShift + 140) % 360}, 75%, 45%, 0.14)`);
        glowGrad.addColorStop(1, 'rgba(2, 6, 23, 0.45)');
        ctx.fillStyle = glowGrad;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rMazeAngle);
      ctx.translate(-rPx, -rPy);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const t = grid[r][c] as SpecialTileType;
          if (t === SpecialTileType.EMPTY || t === SpecialTileType.PLAYER_START)
            continue;
          const wx = c * S1_TILE_SIZE;
          const wy = r * S1_TILE_SIZE;

          if (
            t === SpecialTileType.WALL_BLUE ||
            t === SpecialTileType.WALL_YELLOW ||
            t === SpecialTileType.WALL_PINK
          ) {
            const customWallColor = blockColors[`${r},${c}`];
            ctx.fillStyle =
              customWallColor ||
              (t === SpecialTileType.WALL_BLUE
                ? '#2563EB'
                : t === SpecialTileType.WALL_YELLOW
                ? '#EAB308'
                : '#DB2777');
            ctx.fillRect(wx + 1, wy + 1, S1_TILE_SIZE - 2, S1_TILE_SIZE - 2);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(wx + 3, wy + 3, S1_TILE_SIZE - 6, S1_TILE_SIZE - 6);
          } else if (t === SpecialTileType.GEM_BREAKABLE) {
            ctx.fillStyle = tick % 10 < 5 ? '#38BDF8' : '#A855F7';
            ctx.beginPath();
            ctx.arc(wx + 14, wy + 14, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.stroke();
          } else if (t === SpecialTileType.BUMPER) {
            ctx.fillStyle = '#EF4444';
            ctx.beginPath();
            ctx.arc(wx + 14, wy + 14, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.stroke();
          } else if (t === SpecialTileType.GOAL_EXIT) {
            ctx.fillStyle = '#EA580C';
            ctx.beginPath();
            ctx.arc(wx + 14, wy + 14, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 7px "JetBrains Mono", monospace';
            ctx.fillText('GOAL', wx + 4, wy + 17);
          } else if (t === SpecialTileType.REVERSE_ROT) {
            ctx.fillStyle = '#10B981';
            ctx.beginPath();
            ctx.arc(wx + 14, wy + 14, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            ctx.fillText('R', wx + 10, wy + 18);
          } else if (t === SpecialTileType.SPEED_UP) {
            ctx.fillStyle = '#A855F7';
            ctx.beginPath();
            ctx.arc(wx + 14, wy + 14, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 8px "JetBrains Mono", monospace';
            ctx.fillText('UP', wx + 8, wy + 17);
          } else if (t === SpecialTileType.RING) {
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(wx + 14, wy + 14, 7, 0, Math.PI * 2);
            ctx.stroke();
          } else if (t === SpecialTileType.CHAOS_EMERALD) {
            ctx.fillStyle = emeraldInfo.color;
            ctx.beginPath();
            ctx.moveTo(wx + 14, wy + 2);
            ctx.lineTo(wx + 26, wy + 12);
            ctx.lineTo(wx + 14, wy + 26);
            ctx.lineTo(wx + 2, wy + 12);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      // Draw Spinning Player Ball in Center of Viewport
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rTick * 0.35);
      ctx.fillStyle = spec.primaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = spec.secondaryColor;
      ctx.beginPath();
      ctx.arc(3, -3, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const loopS1 = (now: number) => {
      if (lastFrameTime === null) {
        lastFrameTime = now;
        lastRenderTime = now;
      }
      const rawDt = Math.max(0, Math.min(100, now - lastFrameTime));
      lastFrameTime = now;
      physicsAccumulator = Math.min(100, physicsAccumulator + rawDt);

      const stepPeriodMs = PHYSICS_STEP_MS / gameSpeedRef.current;
      let steps = 0;
      let didStep = false;
      while (physicsAccumulator >= stepPeriodMs && steps < 4) {
        physicsAccumulator -= stepPeriodMs;
        steps++;
        didStep = true;
        prevPx = px;
        prevPy = py;
        prevMazeAngle = mazeAngle;
        prevTick = tick;
        stepS1();
      }
      if (!hasRenderedFirstFrame && !didStep) {
        physicsAccumulator = 0;
        prevPx = px;
        prevPy = py;
        prevMazeAngle = mazeAngle;
        prevTick = tick;
        stepS1();
      }

      const targetIntervalMs = 1000 / targetFpsRef.current;
      if (!hasRenderedFirstFrame || now - lastRenderTime >= targetIntervalMs - 1.5) {
        hasRenderedFirstFrame = true;
        lastRenderTime = now;
        const useInterp = targetFpsRef.current === 60;
        const alpha = useInterp
          ? Math.max(0, Math.min(1, physicsAccumulator / stepPeriodMs))
          : 1;
        const rPx = prevPx + (px - prevPx) * alpha;
        const rPy = prevPy + (py - prevPy) * alpha;
        const rAngle = prevMazeAngle + (mazeAngle - prevMazeAngle) * alpha;
        const rTick = prevTick + (tick - prevTick) * alpha;
        renderS1(rPx, rPy, rAngle, rTick);
      }

      animId = requestAnimationFrame(loopS1);
    };

    animId = requestAnimationFrame(loopS1);
    return () => cancelAnimationFrame(animId);
  }, [stageData, activeCharacter, runKey]);

  const enterFullscreen = useCallback(async () => {
    if (onEnterFullscreen) {
      onEnterFullscreen();
      return;
    }
    setLocalFullscreen(true);
    const el = document.documentElement;
    if (el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
      try {
        await el.requestFullscreen();
      } catch {
        // CSS fixed fullscreen fallback stays active
      }
    }
  }, [onEnterFullscreen]);

  const exitFullscreen = useCallback(async () => {
    if (onExitFullscreen) {
      onExitFullscreen();
      return;
    }
    setLocalFullscreen(false);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
  }, [onExitFullscreen]);

  return (
    <div className="max-w-[1420px] mx-auto px-6 py-5 space-y-5">
      {/* Top Bar: 7 Chaos Emeralds & 7 Super Emeralds Tracker */}
      <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold text-white">
              {allChaosCollected
                ? 'Hidden Palace: 7 Super Emeralds (Hyper Forms Unlocked!)'
                : `Special Stage ${activeStageNumber} · Rotating 360° Maze`}
            </h1>
            <button
              onClick={onReturnToZone}
              className="flex items-center gap-1 px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {returnLabel}
            </button>
            <span className="flex items-center gap-1 text-xs text-emerald-400 font-medium">
              <Gamepad2 className="w-3.5 h-3.5" />
              Gamepad &amp; In-Screen Joystick Ready
            </span>
          </div>
          <p className="text-xs text-slate-400">
            {allChaosCollected
              ? 'All 7 Chaos Emeralds collected! Complete Special Stages 1–7 to awaken the 7 Super Emeralds for Hyper Forms!'
              : 'Collect all 7 Chaos Emeralds to unlock Super Forms and awaken the 7 Super Emeralds!'}
          </p>
        </div>

        {/* Chaos Emeralds & Super Emeralds Visual Row */}
        <div className="flex flex-wrap items-center gap-3 bg-[#0B0F19] px-4 py-2.5 rounded-xl border border-slate-800">
          <div className="flex items-center gap-2">
            {(allChaosCollected ? SUPER_EMERALD_INFO : CHAOS_EMERALD_INFO).map(
              (em, idx) => {
                const collected = allChaosCollected
                  ? superEmeralds[idx]
                  : chaosEmeralds[idx];
                return (
                  <button
                    key={em.number}
                    onClick={() => {
                      if (noCheatsMode) return;
                      onSelectStageNumber(em.number);
                      resetForStageChange();
                    }}
                    className={`w-7 h-7 flex items-center justify-center border transition-transform ${
                      noCheatsMode ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      allChaosCollected ? 'rotate-45 rounded-md' : 'rounded-lg'
                    } ${
                      activeStageNumber === em.number
                        ? 'scale-110 border-white'
                        : 'border-slate-700'
                    }`}
                    style={{
                      backgroundColor: collected ? em.color : '#1E293B',
                      opacity: collected ? 1 : 0.45,
                    }}
                    title={`${em.name} (${collected ? 'Collected' : 'Not Collected'})`}
                  >
                    <span
                      className={`text-[10px] font-mono font-bold text-slate-950 ${
                        allChaosCollected ? '-rotate-45' : ''
                      }`}
                    >
                      {em.number}
                    </span>
                  </button>
                );
              }
            )}
          </div>
          {noCheatsMode ? (
            <span className="px-2.5 py-1 text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-md whitespace-nowrap">
              PLAY GAME MODE • NO CHEATS
            </span>
          ) : (
            <button
              onClick={onToggleAllEmeralds}
              className="px-2.5 py-1 text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {!allChaosCollected
                ? 'Unlock 7 Chaos Emeralds'
                : !allSuperCollected
                ? 'Unlock 7 Super Emeralds (Hyper)'
                : 'Reset All Emeralds'}
            </button>
          )}
        </div>
      </div>

      {/* Stage Selector & Quick Controls */}
      <div className="bg-[#131B2E] border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
          {[1, 2, 3, 4, 5, 6, 7].map((num) => (
            <button
              key={num}
              disabled={noCheatsMode}
              onClick={() => {
                if (noCheatsMode) return;
                onSelectStageNumber(num);
                resetForStageChange();
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeStageNumber === num
                  ? 'bg-blue-600 text-white'
                  : noCheatsMode
                  ? 'text-slate-600 cursor-not-allowed'
                  : 'text-slate-400 hover:text-white cursor-pointer'
              }`}
            >
              Stage {num}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTouchControls((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              showTouchControls
                ? 'bg-blue-600/25 border-blue-500 text-blue-300'
                : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>In-Screen Joystick</span>
          </button>

          {onChangeGameSpeed && (
            <button
              type="button"
              onClick={() => onChangeGameSpeed(gameSpeed === 1 ? 1.2 : 1)}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                gameSpeed === 1.2
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-200 hover:border-cyan-500/60'
              }`}
              title="Toggle 1.0x Normal / 1.2x Fast Game Speed"
            >
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              <span>{gameSpeed === 1.2 ? '1.2x' : '1.0x'}</span>
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Open Options"
            >
              <Settings className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden sm:inline">Options</span>
            </button>
          )}

          <button
            type="button"
            onClick={isFullscreen ? exitFullscreen : enterFullscreen}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              isFullscreen
                ? 'bg-amber-600/25 border-amber-500 text-amber-200'
                : 'bg-blue-600/20 hover:bg-blue-600/35 border-blue-500/40 text-blue-200'
            }`}
            title={isFullscreen ? 'Exit Fullscreen' : 'Play in Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>

          {!noCheatsMode && onOpenSpecialEditor && (
            <button
              type="button"
              onClick={onOpenSpecialEditor}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit in Special Stage Editor</span>
            </button>
          )}
        </div>
      </div>

      {/* Playable Sonic 1 360° Rotating Maze Viewport */}
      <div className="space-y-4">
        <div className="bg-[#131B2E] border border-slate-800 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-bold text-white">
              {stageData.name} · {activeEmeraldInfo.name}
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300">{statusBanner.message}</span>
          </div>
          <div className="flex items-center gap-4 font-mono">
            <span className="text-yellow-400 font-bold">
              RINGS: {statusBanner.rings}
            </span>
          </div>
        </div>

        <div
          onPointerDown={() => {
            const active = document.activeElement as HTMLElement | null;
            if (
              active &&
              (active.tagName === 'SELECT' || active.tagName === 'INPUT')
            ) {
              active.blur();
            }
          }}
          onContextMenu={(e) => e.preventDefault()}
          style={
            isFullscreen
              ? { touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }
              : { WebkitUserSelect: 'none', userSelect: 'none' }
          }
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 bg-[#050811] flex items-center justify-center p-1 sm:p-3 overflow-hidden touch-none select-none'
              : 'relative bg-[#090D16] border border-slate-800 rounded-xl overflow-hidden shadow-2xl select-none'
          }
        >
          <canvas
            ref={playCanvasRef}
            width={920}
            height={500}
            style={isFullscreen ? { touchAction: 'none' } : undefined}
            className={
              isFullscreen
                ? 'w-full h-full max-w-full max-h-full object-contain block select-none touch-none rounded-lg shadow-2xl'
                : 'w-full h-auto block mx-auto select-none'
            }
          />

          {isFullscreen ? (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
              <button
                type="button"
                onClick={exitFullscreen}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-slate-950/90 hover:bg-rose-600 text-white border border-slate-600/80 hover:border-rose-400 rounded-lg shadow-xl backdrop-blur-sm transition-colors cursor-pointer"
                title="Exit Fullscreen (Esc)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Fullscreen</span>
              </button>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-slate-950/90 hover:bg-blue-600 text-slate-200 hover:text-white border border-slate-600/80 rounded-lg shadow-xl backdrop-blur-sm transition-colors cursor-pointer"
                  title="Game Options"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Options</span>
                </button>
              )}
            </div>
          ) : (
            !showTouchControls && (
              <button
                type="button"
                onClick={enterFullscreen}
                className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold bg-slate-950/80 hover:bg-blue-600 text-slate-200 hover:text-white border border-slate-700/80 rounded-lg shadow-lg backdrop-blur-sm transition-colors cursor-pointer"
                title="Fullscreen Mode"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </button>
            )
          )}

          {showTouchControls && statusBanner.type === 'playing' && (
            <VirtualControlsOverlay
              onChange={(st) => {
                touchInputRef.current = {
                  left: st.left,
                  right: st.right,
                  up: st.up,
                  down: st.down,
                };
              }}
              onJumpJustPressed={() => {
                jumpJustPressedRef.current = true;
              }}
            />
          )}

          {statusBanner.type !== 'playing' && (
            <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6 z-30">
              <div className="bg-[#131B2E] border border-slate-700 rounded-2xl max-w-md w-full p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mx-auto text-amber-400">
                  {statusBanner.type === 'won' ? (
                    <Award className="w-6 h-6" />
                  ) : (
                    <Sparkles className="w-6 h-6" />
                  )}
                </div>
                <h2 className="text-xl font-bold text-white">
                  {statusBanner.message}
                </h2>
                <p className="text-xs text-slate-400">
                  Automatically returning...
                </p>
                <div className="pt-2">
                  <button
                    onClick={onReturnToZone}
                    className="w-full py-2.5 px-4 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors cursor-pointer"
                  >
                    {returnLabel} Now
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
