import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  SplitSquareHorizontal,
  SplitSquareVertical,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { soundFX } from '../audio/soundEngine';
import {
  CHARACTER_SPECS,
} from '../data/presets';
import { spawnGimmicksFromLevel } from '../engine/gimmickSystem';
import { drawInGameHud } from '../engine/hudRenderer';
import {
  createPlayerEntity,
  spawnBadniksFromGrid,
  spawnBossesFromGrid,
  StepContext,
  TILE_SIZE,
  triggerSuperTransformation,
  updatePlayerPhysics,
  updateWorldEntities,
} from '../engine/physicsEngine';
import { renderViewport } from '../engine/renderer';
import {
  ActiveBadnik,
  ActiveBoss,
  BadnikProjectile,
  CharacterId,
  ControlInputState,
  LevelCheckpointSession,
  LevelData,
  MultiplayerMode,
  ParticleFX,
  PlayerEntity,
  ScatteredRing,
  SplitOrientation,
  TilesetConfig,
  TileType,
  VisualQuality,
} from '../types/engine';
import { VirtualControlsOverlay } from './VirtualControlsOverlay';

interface GameStageProps {
  levels: LevelData[];
  activeLevelId: string;
  tilesets: TilesetConfig[];
  p1Character: CharacterId;
  p2Character: CharacterId;
  multiplayerMode: MultiplayerMode;
  splitOrientation: SplitOrientation;
  chaosEmeralds: boolean[];
  superEmeralds: boolean[];
  lives: number;
  onChangeLives: React.Dispatch<React.SetStateAction<number>>;
  onGameOver: () => void;
  checkpointSession: LevelCheckpointSession | null;
  noCheatsMode?: boolean;
  onResetCampaign?: () => void;
  onSaveCheckpointSession: (session: LevelCheckpointSession) => void;
  onClearCheckpointSession: (levelId: string) => void;
  onSelectLevel: (id: string) => void;
  onChangeP1Character: (c: CharacterId) => void;
  onChangeP2Character: (c: CharacterId) => void;
  onChangeMultiplayerMode: (m: MultiplayerMode) => void;
  onChangeSplitOrientation: (o: SplitOrientation) => void;
  onOpenEditor: () => void;
  onEnterSpecialStage: () => void;
  onExportStagePackage?: (levelId?: string) => void;
  onImportStagePackage?: (rawJsonText: string) => void;
  isFullscreen?: boolean;
  onEnterFullscreen?: () => void;
  onExitFullscreen?: () => void;
  targetFps?: 30 | 60;
  particlesEnabled?: boolean;
  sfxEnabled?: boolean;
  gameSpeed?: 1 | 1.2;
  visualQuality?: VisualQuality;
  cameraLookAhead?: boolean;
  crispPixels?: boolean;
  onChangeTargetFps?: (fps: 30 | 60) => void;
  onToggleParticles?: () => void;
  onToggleSfx?: () => void;
  onChangeGameSpeed?: (spd: 1 | 1.2) => void;
  onChangeVisualQuality?: (q: VisualQuality) => void;
  onOpenSettings?: () => void;
}

interface HudTelemetry {
  p1Rings: number;
  p1Score: number;
  p1Lives: number;
  p1NextLifeRings: number;
  p1Speed: number;
  p1State: string;
  p1Shield: string;
  p1IsSuper: boolean;
  p1IsHyper: boolean;
  p1Progress: number;
  p2Rings: number;
  p2Score: number;
  p2Speed: number;
  p2State: string;
  p2IsSuper: boolean;
  p2IsHyper: boolean;
  p2Progress: number;
  bossHp: number | null;
  bossMaxHp: number | null;
  bossType:
    | 'eggman'
    | 'marble'
    | 'starlight'
    | 'hilltop'
    | 'chemical'
    | 'mystic'
    | 'silversonic'
    | 'deathegg'
    | 'custom'
    | null;
  elapsedMs: number;
  actCleared: boolean;
  gameOver: boolean;
  winnerLabel: string | null;
  p1InWater: boolean;
  p1BreathSec: number;
  p1GravityDir: 1 | -1;
}

export const GameStage: React.FC<GameStageProps> = ({
  levels,
  activeLevelId,
  tilesets,
  p1Character,
  p2Character,
  multiplayerMode,
  splitOrientation,
  chaosEmeralds,
  superEmeralds,
  lives,
  onChangeLives,
  onGameOver,
  checkpointSession,
  noCheatsMode = false,
  onResetCampaign,
  onSaveCheckpointSession,
  onClearCheckpointSession,
  onSelectLevel,
  onChangeP1Character,
  onChangeP2Character,
  onChangeMultiplayerMode,
  onChangeSplitOrientation,
  onOpenEditor,
  onEnterSpecialStage,
  onExportStagePackage,
  onImportStagePackage,
  isFullscreen: controlledFullscreen,
  onEnterFullscreen,
  onExitFullscreen,
  targetFps = 60,
  particlesEnabled = true,
  sfxEnabled = true,
  gameSpeed = 1,
  visualQuality = 'normal',
  cameraLookAhead = true,
  crispPixels = false,
  onChangeTargetFps,
  onToggleParticles,
  onToggleSfx,
  onChangeGameSpeed,
  onChangeVisualQuality,
  onOpenSettings,
}) => {
  const activeLevel = levels.find((l) => l.id === activeLevelId) || levels[0];
  const activeTileset =
    tilesets.find((t) => t.id === activeLevel.tilesetId) || tilesets[0];
  const stageFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportStageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportStagePackage) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportStagePackage(String(reader.result));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const allEmeraldsCollected = chaosEmeralds.every(Boolean);
  const allSuperEmeraldsCollected =
    allEmeraldsCollected && superEmeralds.every(Boolean);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameViewportRef = useRef<HTMLDivElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;
  const targetFpsRef = useRef<30 | 60>(targetFps);
  targetFpsRef.current = targetFps;
  const particlesEnabledRef = useRef<boolean>(particlesEnabled);
  particlesEnabledRef.current = particlesEnabled;
  const gameSpeedRef = useRef<1 | 1.2>(gameSpeed);
  gameSpeedRef.current = gameSpeed;
  const visualQualityRef = useRef<VisualQuality>(visualQuality);
  visualQualityRef.current = visualQuality;
  const cameraLookAheadRef = useRef<boolean>(cameraLookAhead);
  cameraLookAheadRef.current = cameraLookAhead;
  const crispPixelsRef = useRef<boolean>(crispPixels);
  crispPixelsRef.current = crispPixels;
  const [localFullscreen, setLocalFullscreen] = useState(false);
  const isFullscreen =
    controlledFullscreen !== undefined ? controlledFullscreen : localFullscreen;
  const [restartCounter, setRestartCounter] = useState(0);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(true);

  const manualSuperRequestRef = useRef<boolean>(false);
  const touchInputRef = useRef<{
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    jump: boolean;
    special: boolean;
  }>({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    special: false,
  });

  const [hud, setHud] = useState<HudTelemetry>({
    p1Rings: 0,
    p1Score: 0,
    p1Lives: lives,
    p1NextLifeRings: 100,
    p1Speed: 0,
    p1State: 'idle',
    p1Shield: 'none',
    p1IsSuper: false,
    p1IsHyper: false,
    p1Progress: 0,
    p2Rings: 0,
    p2Score: 0,
    p2Speed: 0,
    p2State: 'idle',
    p2IsSuper: false,
    p2IsHyper: false,
    p2Progress: 0,
    bossHp: null,
    bossMaxHp: null,
    bossType: null,
    elapsedMs: 0,
    actCleared: false,
    gameOver: false,
    winnerLabel: null,
    p1InWater: false,
    p1BreathSec: 30,
    p1GravityDir: 1,
  });

  const [sfxVol, setSfxVol] = useState<number>(() => soundFX.getSfxVolume());

  // Live Keyboard & Gamepad Input Ref
  const keysDownRef = useRef<Set<string>>(new Set());
  const prevJumpRef = useRef<{ p1: boolean; p2: boolean }>({ p1: false, p2: false });
  const prevSpecRef = useRef<{ p1: boolean; p2: boolean }>({ p1: false, p2: false });

  useEffect(() => {
    const resetAllInputs = () => {
      keysDownRef.current.clear();
      prevJumpRef.current = { p1: false, p2: false };
      prevSpecRef.current = { p1: false, p2: false };
      touchInputRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        special: false,
      };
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
      if (isTextTypingElement(active)) {
        return;
      }
      if (
        [
          'Space',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Enter',
          'Slash',
        ].includes(e.code)
      ) {
        e.preventDefault();
        // If focus was lingering on a <select> or <button> or range slider, blur it so gameplay takes over
        if (
          active &&
          (active.tagName === 'SELECT' ||
            active.tagName === 'BUTTON' ||
            active.tagName === 'INPUT')
        ) {
          (active as HTMLElement).blur();
        }
      }
      keysDownRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.code);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        resetAllInputs();
      }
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

  const handleRestartStage = useCallback(() => {
    onClearCheckpointSession(activeLevel.id);
    setIsPaused(false);
    setRestartCounter((c) => c + 1);
  }, [activeLevel.id, onClearCheckpointSession]);

  // Keep latest callbacks in refs so the 60FPS loop doesn't restart unnecessarily
  const sessionRef = useRef<LevelCheckpointSession | null>(checkpointSession);
  sessionRef.current = checkpointSession;
  const saveSessionRef = useRef(onSaveCheckpointSession);
  saveSessionRef.current = onSaveCheckpointSession;
  const enterSpecialRef = useRef(onEnterSpecialStage);
  enterSpecialRef.current = onEnterSpecialStage;
  const livesRef = useRef<number>(lives);
  livesRef.current = lives;
  const onChangeLivesRef = useRef(onChangeLives);
  onChangeLivesRef.current = onChangeLives;
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;
  const showTouchRef = useRef<boolean>(showTouchControls);
  showTouchRef.current = showTouchControls;
  const chaosRef = useRef<boolean[]>(chaosEmeralds);
  chaosRef.current = chaosEmeralds;
  const superEmRef = useRef<boolean[]>(superEmeralds);
  superEmRef.current = superEmeralds;

  // Automatically trigger Game Over reset after 3.2s when player runs out of lives
  useEffect(() => {
    if (!hud.gameOver) return;
    const timer = window.setTimeout(() => {
      setHud((prev) => ({ ...prev, gameOver: false, p1Lives: 3 }));
      onGameOverRef.current();
      setRestartCounter((c) => c + 1);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [hud.gameOver]);

  // Main 60 FPS Game Loop
  useEffect(() => {
    let animId = 0;
    let tick = 0;

    // Clone mutable working grid
    const workingGrid = activeLevel.grid.map((row) => [...row]);

    // Check if returning from a Special Stage to a saved Checkpoint in this level!
    const existingSession =
      sessionRef.current && sessionRef.current.levelId === activeLevel.id
        ? sessionRef.current
        : null;

    const collectedRingSet = new Set<string>(
      existingSession ? existingSession.collectedGiantRings : []
    );

    // Permanently remove any Giant Rings already collected in this Zone so they CANNOT be collected again!
    for (const key of collectedRingSet) {
      const [colStr, rowStr] = key.split(',');
      const c = Number(colStr);
      const r = Number(rowStr);
      if (
        !Number.isNaN(c) &&
        !Number.isNaN(r) &&
        workingGrid[r]?.[c] === TileType.GIANT_RING
      ) {
        workingGrid[r][c] = TileType.EMPTY;
      }
    }

    const p1 = createPlayerEntity(
      1,
      p1Character,
      activeLevel.p1Spawn.x,
      activeLevel.p1Spawn.y,
      false
    );
    p1.lives = Math.max(1, livesRef.current);
    const p2 = createPlayerEntity(
      2,
      p2Character,
      activeLevel.p2Spawn.x,
      activeLevel.p2Spawn.y,
      multiplayerMode === 'solo_ai'
    );

    // If returning from Special Stage, teleport directly to newest checkpoint!
    if (existingSession) {
      p1.x = existingSession.checkpointX;
      p1.y = existingSession.checkpointY;
      p1.checkpointX = existingSession.checkpointX;
      p1.checkpointY = existingSession.checkpointY;
      p1.camX = Math.max(0, p1.x - 240);
      p1.camY = Math.max(0, p1.y - 180);
      p1.rings = existingSession.savedRings;
      p1.score = existingSession.savedScore;

      p2.x = existingSession.checkpointX - 32;
      p2.y = existingSession.checkpointY;
      p2.checkpointX = existingSession.checkpointX - 32;
      p2.checkpointY = existingSession.checkpointY;
      p2.camX = p1.camX;
      p2.camY = p1.camY;
    }

    let lastSavedCheckpointX = p1.checkpointX;
    let lastSavedCheckpointY = p1.checkpointY;

    const stepCtx: StepContext = {
      level: activeLevel,
      grid: workingGrid,
      badniks: spawnBadniksFromGrid(activeLevel),
      bosses: spawnBossesFromGrid(activeLevel),
      projectiles: [],
      scatteredRings: [],
      particles: [],
      hazards: [],
      gimmicks: spawnGimmicksFromLevel(activeLevel),
      players: multiplayerMode === 'single' ? [p1] : [p1, p2],
      allEmeraldsCollected,
      allSuperEmeraldsCollected,
      elapsedMs: existingSession ? existingSession.elapsedMs : 0,
      cameraLookAhead: cameraLookAheadRef.current,
    };

    const pollInput = (playerNum: 1 | 2): ControlInputState => {
      const k = keysDownRef.current;
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads[playerNum - 1];

      if (playerNum === 1) {
        const soloArrows =
          (multiplayerMode === 'single' || multiplayerMode === 'solo_ai') &&
          !k.has('Enter') &&
          !k.has('Slash') &&
          !k.has('Numpad0');

        const t = touchInputRef.current;
        const left =
          t.left ||
          k.has('KeyA') ||
          (soloArrows && k.has('ArrowLeft')) ||
          Boolean(pad && (pad.axes[0] < -0.3 || pad.buttons[14]?.pressed));
        const right =
          t.right ||
          k.has('KeyD') ||
          (soloArrows && k.has('ArrowRight')) ||
          Boolean(pad && (pad.axes[0] > 0.3 || pad.buttons[15]?.pressed));
        const up =
          t.up ||
          k.has('KeyW') ||
          (soloArrows && k.has('ArrowUp')) ||
          Boolean(pad && (pad.axes[1] < -0.3 || pad.buttons[12]?.pressed));
        const down =
          t.down ||
          k.has('KeyS') ||
          (soloArrows && k.has('ArrowDown')) ||
          Boolean(pad && (pad.axes[1] > 0.3 || pad.buttons[13]?.pressed));
        const jumpHeld =
          t.jump ||
          k.has('Space') ||
          k.has('KeyJ') ||
          k.has('KeyZ') ||
          Boolean(pad && (pad.buttons[0]?.pressed || pad.buttons[1]?.pressed));
        const specialHeld =
          t.special ||
          k.has('KeyC') ||
          k.has('KeyX') ||
          k.has('ShiftLeft') ||
          k.has('KeyK') ||
          Boolean(pad && (pad.buttons[2]?.pressed || pad.buttons[3]?.pressed));

        const jumpJustPressed = jumpHeld && !prevJumpRef.current.p1;
        prevJumpRef.current.p1 = jumpHeld;

        const specialJustPressed = specialHeld && !prevSpecRef.current.p1;
        prevSpecRef.current.p1 = specialHeld;

        return {
          left,
          right,
          up,
          down,
          jumpHeld,
          jumpJustPressed,
          specialHeld,
          specialJustPressed,
        };
      } else {
        const left =
          k.has('ArrowLeft') ||
          Boolean(pad && (pad.axes[0] < -0.3 || pad.buttons[14]?.pressed));
        const right =
          k.has('ArrowRight') ||
          Boolean(pad && (pad.axes[0] > 0.3 || pad.buttons[15]?.pressed));
        const up =
          k.has('ArrowUp') ||
          Boolean(pad && (pad.axes[1] < -0.3 || pad.buttons[12]?.pressed));
        const down =
          k.has('ArrowDown') ||
          Boolean(pad && (pad.axes[1] > 0.3 || pad.buttons[13]?.pressed));
        const jumpHeld =
          k.has('Enter') ||
          k.has('Slash') ||
          k.has('Numpad0') ||
          Boolean(pad && (pad.buttons[0]?.pressed || pad.buttons[1]?.pressed));
        const specialHeld =
          k.has('ShiftRight') ||
          k.has('Period') ||
          k.has('Numpad1') ||
          Boolean(pad && (pad.buttons[2]?.pressed || pad.buttons[3]?.pressed));

        const jumpJustPressed = jumpHeld && !prevJumpRef.current.p2;
        prevJumpRef.current.p2 = jumpHeld;

        const specialJustPressed = specialHeld && !prevSpecRef.current.p2;
        prevSpecRef.current.p2 = specialHeld;

        return {
          left,
          right,
          up,
          down,
          jumpHeld,
          jumpJustPressed,
          specialHeld,
          specialJustPressed,
        };
      }
    };

    const PHYSICS_STEP_MS = 1000 / 30;
    let lastFrameTime: number | null = null;
    let lastRenderTime = 0;
    let physicsAccumulator = 0;
    let hasRenderedFirstFrame = false;

    interface PlayerVisualSnap {
      x: number;
      y: number;
      camX: number;
      camY: number;
      groundAngle: number;
      animTimer: number;
      flickies: Array<{ x: number; y: number; wingPhase: number }>;
    }
    interface WorldVisualSnap {
      tick: number;
      players: [PlayerVisualSnap, PlayerVisualSnap];
      badniks: Map<string, { x: number; y: number }>;
      bosses: Map<string, { x: number; y: number; ballSwingAngle: number }>;
      projectiles: Map<BadnikProjectile, { x: number; y: number }>;
      scatteredRings: Map<ScatteredRing, { x: number; y: number }>;
      particles: Map<ParticleFX, { x: number; y: number }>;
    }

    const snapPlayer = (p: PlayerEntity): PlayerVisualSnap => ({
      x: p.x,
      y: p.y,
      camX: p.camX,
      camY: p.camY,
      groundAngle: p.groundAngle,
      animTimer: p.animTimer,
      flickies: (p.superFlickies || []).map((f) => ({
        x: f.x,
        y: f.y,
        wingPhase: f.wingPhase,
      })),
    });

    const captureSnapshot = (): WorldVisualSnap => {
      const badniks = new Map<string, { x: number; y: number }>();
      for (const b of stepCtx.badniks) badniks.set(b.id, { x: b.x, y: b.y });
      const bosses = new Map<string, { x: number; y: number; ballSwingAngle: number }>();
      for (const b of stepCtx.bosses) {
        bosses.set(b.id, { x: b.x, y: b.y, ballSwingAngle: b.ballSwingAngle });
      }
      const projectiles = new Map<BadnikProjectile, { x: number; y: number }>();
      for (const pr of stepCtx.projectiles) projectiles.set(pr, { x: pr.x, y: pr.y });
      const scatteredRings = new Map<ScatteredRing, { x: number; y: number }>();
      for (const sr of stepCtx.scatteredRings) scatteredRings.set(sr, { x: sr.x, y: sr.y });
      const particles = new Map<ParticleFX, { x: number; y: number }>();
      for (const pt of stepCtx.particles) particles.set(pt, { x: pt.x, y: pt.y });
      return {
        tick,
        players: [snapPlayer(p1), snapPlayer(p2)],
        badniks,
        bosses,
        projectiles,
        scatteredRings,
        particles,
      };
    };

    const lerpAngle = (a: number, b: number, t: number) => {
      let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return a + diff * t;
    };

    let prevSnap: WorldVisualSnap = captureSnapshot();

    const runOnePhysicsStep = (): boolean => {
      prevSnap = captureSnapshot();
      tick++;
      const bothFinished =
        p1.finishedTimeMs !== null &&
        (multiplayerMode === 'single' ||
          p2.isAI ||
          p2.finishedTimeMs !== null ||
          multiplayerMode === 'versus_split');

      if (!bothFinished) {
        stepCtx.elapsedMs += PHYSICS_STEP_MS;
      }

      // Sync runtime character selection & emerald status
      p1.character = p1Character;
      p2.character = p2Character;
      p2.isAI = multiplayerMode === 'solo_ai';
      stepCtx.allEmeraldsCollected = allEmeraldsCollected;
      stepCtx.allSuperEmeraldsCollected = allSuperEmeraldsCollected;
      stepCtx.cameraLookAhead = cameraLookAheadRef.current;

      if (manualSuperRequestRef.current) {
        manualSuperRequestRef.current = false;
        if (allEmeraldsCollected && p1.rings >= 50) {
          triggerSuperTransformation(p1, stepCtx);
        }
      }

      const in1 = pollInput(1);
      const in2 = pollInput(2);

      if (!p1.gameOverTriggered) {
        updatePlayerPhysics(p1, in1, null, stepCtx);
        if (multiplayerMode !== 'single') {
          updatePlayerPhysics(p2, in2, p1, stepCtx);
        }
        updateWorldEntities(stepCtx);
      }

      if (!particlesEnabledRef.current && stepCtx.particles.length > 0) {
        stepCtx.particles = stepCtx.particles.filter(
          (pt) => pt.type === 'score_popup'
        );
      }

      // Sync any lives gained (+1 per 100 rings or 1-UP monitor) or lost (-1 on death)
      if (p1.livesDeltaThisFrame && p1.livesDeltaThisFrame !== 0) {
        const delta = p1.livesDeltaThisFrame;
        p1.livesDeltaThisFrame = 0;
        const updatedLives = Math.max(0, p1.lives);
        livesRef.current = updatedLives;
        if (updatedLives > 0 || delta > 0) {
          onChangeLivesRef.current(updatedLives);
        }
      }

      // Persist newest checkpoint if P1 activated a new Star Post!
      if (
        p1.checkpointX !== lastSavedCheckpointX ||
        p1.checkpointY !== lastSavedCheckpointY
      ) {
        lastSavedCheckpointX = p1.checkpointX;
        lastSavedCheckpointY = p1.checkpointY;
        saveSessionRef.current({
          levelId: activeLevel.id,
          checkpointX: p1.checkpointX,
          checkpointY: p1.checkpointY,
          collectedGiantRings: Array.from(collectedRingSet),
          savedRings: p1.rings,
          savedScore: p1.score,
          elapsedMs: stepCtx.elapsedMs,
        });
      }

      // Check if either player jumped into a Giant Special Stage Ring!
      if (p1.enteredGiantRing || p2.enteredGiantRing) {
        const ringKey = p1.collectedGiantRingKey || p2.collectedGiantRingKey;
        if (ringKey) {
          collectedRingSet.add(ringKey);
        }
        p1.enteredGiantRing = false;
        p2.enteredGiantRing = false;
        p1.collectedGiantRingKey = null;
        p2.collectedGiantRingKey = null;

        // Save checkpoint session & collected Giant Ring so this Giant Ring can NEVER be collected again!
        saveSessionRef.current({
          levelId: activeLevel.id,
          checkpointX: p1.checkpointX,
          checkpointY: p1.checkpointY,
          collectedGiantRings: Array.from(collectedRingSet),
          savedRings: p1.rings,
          savedScore: p1.score,
          elapsedMs: stepCtx.elapsedMs,
        });

        // If all 7 Chaos Emeralds AND all 7 Super Emeralds are already collected, grant +50 Rings in-place!
        if (allSuperEmeraldsCollected) {
          p1.rings += 40;
        } else {
          enterSpecialRef.current();
          return true;
        }
      }

      return false;
    };

    const interpolatePlayer = (p: PlayerEntity, prev: PlayerVisualSnap, alpha: number): PlayerEntity => {
      if (Math.hypot(p.x - prev.x, p.y - prev.y) > 96) {
        return p;
      }
      const flickies =
        p.superFlickies && prev.flickies.length === p.superFlickies.length
          ? p.superFlickies.map((f, idx) => {
              const pf = prev.flickies[idx];
              if (Math.hypot(f.x - pf.x, f.y - pf.y) > 96) return f;
              return {
                ...f,
                x: pf.x + (f.x - pf.x) * alpha,
                y: pf.y + (f.y - pf.y) * alpha,
                wingPhase: pf.wingPhase + (f.wingPhase - pf.wingPhase) * alpha,
              };
            })
          : p.superFlickies;
      return {
        ...p,
        x: prev.x + (p.x - prev.x) * alpha,
        y: prev.y + (p.y - prev.y) * alpha,
        camX: prev.camX + (p.camX - prev.camX) * alpha,
        camY: prev.camY + (p.camY - prev.camY) * alpha,
        groundAngle: lerpAngle(prev.groundAngle, p.groundAngle, alpha),
        animTimer: prev.animTimer + (p.animTimer - prev.animTimer) * alpha,
        superFlickies: flickies,
      };
    };

    const loop = (now: number) => {
      if (lastFrameTime === null) {
        lastFrameTime = now;
        lastRenderTime = now;
      }

      if (isPausedRef.current) {
        lastFrameTime = now;
        lastRenderTime = now;
        animId = requestAnimationFrame(loop);
        return;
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
        const warped = runOnePhysicsStep();
        if (warped) return;
      }

      if (!hasRenderedFirstFrame && !didStep) {
        physicsAccumulator = 0;
        const warped = runOnePhysicsStep();
        if (warped) return;
      }

      const targetIntervalMs = 1000 / targetFpsRef.current;
      const shouldRender =
        !hasRenderedFirstFrame || now - lastRenderTime >= targetIntervalMs - 1.5;

      if (shouldRender) {
        hasRenderedFirstFrame = true;
        lastRenderTime = now;

        const useVisualInterp = targetFpsRef.current === 60;
        const alpha = useVisualInterp
          ? Math.max(0, Math.min(1, physicsAccumulator / stepPeriodMs))
          : 1;
        const renderTick = useVisualInterp
          ? prevSnap.tick + alpha * (tick - prevSnap.tick)
          : tick;

        const rP1 =
          useVisualInterp && alpha < 0.99
            ? interpolatePlayer(p1, prevSnap.players[0], alpha)
            : p1;
        const rP2 =
          useVisualInterp && alpha < 0.99
            ? interpolatePlayer(p2, prevSnap.players[1], alpha)
            : p2;

        const rBadniks: ActiveBadnik[] =
          useVisualInterp && alpha < 0.99
            ? stepCtx.badniks.map((b) => {
                const pb = prevSnap.badniks.get(b.id);
                if (!pb || Math.hypot(b.x - pb.x, b.y - pb.y) > 96) return b;
                return { ...b, x: pb.x + (b.x - pb.x) * alpha, y: pb.y + (b.y - pb.y) * alpha };
              })
            : stepCtx.badniks;

        const rBosses: ActiveBoss[] =
          useVisualInterp && alpha < 0.99
            ? stepCtx.bosses.map((b) => {
                const pb = prevSnap.bosses.get(b.id);
                if (!pb || Math.hypot(b.x - pb.x, b.y - pb.y) > 96) return b;
                return {
                  ...b,
                  x: pb.x + (b.x - pb.x) * alpha,
                  y: pb.y + (b.y - pb.y) * alpha,
                  ballSwingAngle:
                    pb.ballSwingAngle + (b.ballSwingAngle - pb.ballSwingAngle) * alpha,
                };
              })
            : stepCtx.bosses;

        const rProjectiles: BadnikProjectile[] =
          useVisualInterp && alpha < 0.99
            ? stepCtx.projectiles.map((pr) => {
                const pp = prevSnap.projectiles.get(pr);
                if (!pp) return pr;
                return { ...pr, x: pp.x + (pr.x - pp.x) * alpha, y: pp.y + (pr.y - pp.y) * alpha };
              })
            : stepCtx.projectiles;

        const rScattered: ScatteredRing[] =
          useVisualInterp && alpha < 0.99
            ? stepCtx.scatteredRings.map((sr) => {
                const ps = prevSnap.scatteredRings.get(sr);
                if (!ps) return sr;
                return { ...sr, x: ps.x + (sr.x - ps.x) * alpha, y: ps.y + (sr.y - ps.y) * alpha };
              })
            : stepCtx.scatteredRings;

        const rParticles: ParticleFX[] =
          useVisualInterp && alpha < 0.99
            ? stepCtx.particles.map((pt) => {
                const pp = prevSnap.particles.get(pt);
                if (!pp) return pt;
                return { ...pt, x: pp.x + (pt.x - pp.x) * alpha, y: pp.y + (pt.y - pp.y) * alpha };
              })
            : stepCtx.particles;

        // Render Viewport(s)
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const w = canvas.width;
            const h = canvas.height;
            ctx.clearRect(0, 0, w, h);
            ctx.imageSmoothingEnabled = !crispPixelsRef.current;
            const vq = visualQualityRef.current;
            const playersList: PlayerEntity[] =
              multiplayerMode === 'single' ? [rP1] : [rP1, rP2];

            const isSplit =
              multiplayerMode === 'coop_split' || multiplayerMode === 'versus_split';

            const activeBoss =
              rBosses.find((b) => b.alive && b.engaged) ||
              rBosses.find((b) => b.alive) ||
              null;

            if (!isSplit) {
              let camX = rP1.camX;
              let camY = rP1.camY;
              if (
                multiplayerMode === 'coop_shared' &&
                Math.hypot(rP1.x - rP2.x, rP1.y - rP2.y) < 480
              ) {
                camX = (rP1.camX + rP2.camX) / 2;
                camY = (rP1.camY + rP2.camY) / 2;
              }
              renderViewport(
                ctx,
                w,
                h,
                camX,
                camY,
                activeLevel,
                workingGrid,
                activeTileset,
                playersList,
                rBadniks,
                rBosses,
                rProjectiles,
                rScattered,
                rParticles,
                renderTick,
                false,
                stepCtx.hazards,
                false,
                stepCtx.gimmicks,
                undefined,
                particlesEnabledRef.current,
                vq
              );
              drawInGameHud(ctx, {
                viewWidth: w,
                viewHeight: h,
                player: p1,
                partner: multiplayerMode !== 'single' ? p2 : null,
                level: activeLevel,
                elapsedMs: stepCtx.elapsedMs,
                globalTick: tick,
                chaosEmeralds: chaosRef.current,
                superEmeralds: superEmRef.current,
                activeBoss,
                hasTouchControls: showTouchRef.current,
                visualQuality: vq,
              });
            } else if (splitOrientation === 'horizontal') {
              const halfH = Math.floor(h / 2);

              ctx.save();
              ctx.beginPath();
              ctx.rect(0, 0, w, halfH);
              ctx.clip();
              renderViewport(
                ctx,
                w,
                halfH,
                rP1.camX,
                rP1.camY,
                activeLevel,
                workingGrid,
                activeTileset,
                playersList,
                rBadniks,
                rBosses,
                rProjectiles,
                rScattered,
                rParticles,
                renderTick,
                false,
                stepCtx.hazards,
                false,
                stepCtx.gimmicks,
                undefined,
                particlesEnabledRef.current,
                vq
              );
              drawInGameHud(ctx, {
                viewWidth: w,
                viewHeight: halfH,
                player: rP1,
                partner: rP2,
                level: activeLevel,
                elapsedMs: stepCtx.elapsedMs,
                globalTick: tick,
                chaosEmeralds: chaosRef.current,
                superEmeralds: superEmRef.current,
                activeBoss,
                playerLabel: 'P1',
                compact: true,
                visualQuality: vq,
              });
              ctx.restore();

              ctx.save();
              ctx.beginPath();
              ctx.rect(0, halfH, w, halfH);
              ctx.clip();
              ctx.translate(0, halfH);
              renderViewport(
                ctx,
                w,
                halfH,
                rP2.camX,
                rP2.camY,
                activeLevel,
                workingGrid,
                activeTileset,
                playersList,
                rBadniks,
                rBosses,
                rProjectiles,
                rScattered,
                rParticles,
                renderTick,
                false,
                stepCtx.hazards,
                false,
                stepCtx.gimmicks,
                undefined,
                particlesEnabledRef.current,
                vq
              );
              drawInGameHud(ctx, {
                viewWidth: w,
                viewHeight: halfH,
                player: rP2,
                partner: rP1,
                level: activeLevel,
                elapsedMs: stepCtx.elapsedMs,
                globalTick: tick,
                chaosEmeralds: chaosRef.current,
                superEmeralds: superEmRef.current,
                activeBoss,
                playerLabel: 'P2',
                compact: true,
                visualQuality: vq,
              });
              ctx.restore();

              ctx.fillStyle = '#090D16';
              ctx.fillRect(0, halfH - 2, w, 4);
              ctx.fillStyle = '#334155';
              ctx.fillRect(0, halfH - 1, w, 2);
            } else {
              const halfW = Math.floor(w / 2);

              ctx.save();
              ctx.beginPath();
              ctx.rect(0, 0, halfW, h);
              ctx.clip();
              renderViewport(
                ctx,
                halfW,
                h,
                rP1.camX,
                rP1.camY,
                activeLevel,
                workingGrid,
                activeTileset,
                playersList,
                rBadniks,
                rBosses,
                rProjectiles,
                rScattered,
                rParticles,
                renderTick,
                false,
                stepCtx.hazards,
                false,
                stepCtx.gimmicks,
                undefined,
                particlesEnabledRef.current,
                vq
              );
              drawInGameHud(ctx, {
                viewWidth: halfW,
                viewHeight: h,
                player: rP1,
                partner: rP2,
                level: activeLevel,
                elapsedMs: stepCtx.elapsedMs,
                globalTick: tick,
                chaosEmeralds: chaosRef.current,
                superEmeralds: superEmRef.current,
                activeBoss,
                playerLabel: 'P1',
                compact: true,
                visualQuality: vq,
              });
              ctx.restore();

              ctx.save();
              ctx.beginPath();
              ctx.rect(halfW, 0, halfW, h);
              ctx.clip();
              ctx.translate(halfW, 0);
              renderViewport(
                ctx,
                halfW,
                h,
                rP2.camX,
                rP2.camY,
                activeLevel,
                workingGrid,
                activeTileset,
                playersList,
                rBadniks,
                rBosses,
                rProjectiles,
                rScattered,
                rParticles,
                renderTick,
                false,
                stepCtx.hazards,
                false,
                stepCtx.gimmicks,
                undefined,
                particlesEnabledRef.current,
                vq
              );
              drawInGameHud(ctx, {
                viewWidth: halfW,
                viewHeight: h,
                player: rP2,
                partner: rP1,
                level: activeLevel,
                elapsedMs: stepCtx.elapsedMs,
                globalTick: tick,
                chaosEmeralds: chaosRef.current,
                superEmeralds: superEmRef.current,
                activeBoss,
                playerLabel: 'P2',
                compact: true,
                visualQuality: vq,
              });
              ctx.restore();

              ctx.fillStyle = '#090D16';
              ctx.fillRect(halfW - 2, 0, 4, h);
              ctx.fillStyle = '#334155';
              ctx.fillRect(halfW - 1, 0, 2, h);
            }
          }
        }
        }

        // Update React HUD every ~4 physics ticks
        if (didStep && (tick % 4 === 0 || steps > 1)) {
          const levelTotalPx = Math.max(1, (activeLevel.width - 12) * TILE_SIZE);
          const p1Prog = Math.min(100, Math.max(0, Math.round((p1.x / levelTotalPx) * 100)));
          const p2Prog = Math.min(100, Math.max(0, Math.round((p2.x / levelTotalPx) * 100)));

          const activeBoss =
            stepCtx.bosses.find((b) => b.alive && b.engaged) ||
            stepCtx.bosses.find((b) => b.alive);

          let winnerLabel: string | null = null;
          const actCleared = p1.finishedTimeMs !== null || p2.finishedTimeMs !== null;
          if (actCleared) {
            if (multiplayerMode === 'versus_split') {
              if (p1.finishedTimeMs !== null && p2.finishedTimeMs === null) {
                winnerLabel = `Player 1 (${CHARACTER_SPECS[p1.character].name}) Wins the Zone Race!`;
              } else if (p2.finishedTimeMs !== null && p1.finishedTimeMs === null) {
                winnerLabel = `Player 2 (${CHARACTER_SPECS[p2.character].name}) Wins the Zone Race!`;
              } else {
                winnerLabel =
                  p1.score >= p2.score
                    ? `Player 1 (${CHARACTER_SPECS[p1.character].name}) Wins on Score!`
                    : `Player 2 (${CHARACTER_SPECS[p2.character].name}) Wins on Score!`;
              }
            } else {
              winnerLabel = `${activeLevel.name} Act ${activeLevel.act} Clear!`;
            }
          }

          setHud({
            p1Rings: p1.rings,
            p1Score: p1.score,
            p1Lives: p1.lives,
            p1NextLifeRings: p1.nextExtraLifeRingThreshold || 100,
            p1Speed: Math.abs(p1.gsp || p1.vx),
            p1State: p1.state,
            p1Shield: p1.shield,
            p1IsSuper: p1.isSuper,
            p1IsHyper: p1.isHyper,
            p1Progress: p1Prog,
            p2Rings: p2.rings,
            p2Score: p2.score,
            p2Speed: Math.abs(p2.gsp || p2.vx),
            p2State: p2.state,
            p2IsSuper: p2.isSuper,
            p2IsHyper: p2.isHyper,
            p2Progress: p2Prog,
            bossHp: activeBoss ? activeBoss.hp : null,
            bossMaxHp: activeBoss ? activeBoss.maxHp : null,
            bossType: activeBoss ? activeBoss.bossType || 'eggman' : null,
            elapsedMs: stepCtx.elapsedMs,
            actCleared,
            gameOver: Boolean(p1.gameOverTriggered || p1.lives <= 0),
            winnerLabel,
            p1InWater: Boolean(p1.inWater),
            p1BreathSec: Math.max(0, Math.ceil((p1.breathTimer ?? 900) / 30)),
            p1GravityDir: p1.gravityDir ?? 1,
          });
        }
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [
    activeLevel,
    activeTileset,
    p1Character,
    p2Character,
    multiplayerMode,
    splitOrientation,
    allEmeraldsCollected,
    allSuperEmeraldsCollected,
    restartCounter,
  ]);

  const formatTimer = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    const cs = Math.floor((ms % 1000) / 10);
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  const p1TransformName = allSuperEmeraldsCollected
    ? CHARACTER_SPECS[p1Character].hyperName
    : CHARACTER_SPECS[p1Character].superName;

  const normalLevels = levels.filter(
    (l) => l.id !== 'broken-test-01' && l.id !== 'mystic-caverns-act-2'
  );
  const currentActIndex = Math.max(
    0,
    normalLevels.findIndex((l) => l.id === activeLevel.id)
  );

  // If entering campaign / noCheatsMode on Mystic Caverns Act 2, skip it to Chemical Plant Act 1
  useEffect(() => {
    if (noCheatsMode && activeLevel.id === 'mystic-caverns-act-2') {
      const nextLvl =
        normalLevels.find((l) => l.id === 'chemical-plant-act-1') ||
        normalLevels[0];
      if (nextLvl) {
        onClearCheckpointSession(nextLvl.id);
        onSelectLevel(nextLvl.id);
      }
    }
  }, [noCheatsMode, activeLevel.id, normalLevels, onClearCheckpointSession, onSelectLevel]);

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
        // CSS fixed fullscreen fallback remains active in restricted iframes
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
        // Ignore browser fullscreen exit failures
      }
    }
  }, [onExitFullscreen]);

  useEffect(() => {
    if (controlledFullscreen !== undefined) return;
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      if (!active && document.fullscreenEnabled) {
        setLocalFullscreen((prev) => (prev ? false : prev));
      } else if (active) {
        setLocalFullscreen(true);
      }
    };
    const onEscKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && localFullscreen && !document.fullscreenElement) {
        setLocalFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onEscKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onEscKey);
    };
  }, [controlledFullscreen, localFullscreen]);

  return (
    <div className="max-w-[1420px] mx-auto px-6 py-5 space-y-4">
      {/* Play Game (No-Cheat Campaign Mode) Status Banner */}
      {noCheatsMode && (
        <div className="bg-gradient-to-r from-emerald-950/80 via-[#131B2E] to-blue-950/80 border border-emerald-500/40 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-2.5 py-1 text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded-md uppercase tracking-wide">
              Play Game · No-Cheats Mode
            </span>
            <span className="text-sm font-bold text-white">
              Stage {currentActIndex + 1} of {normalLevels.length}: {activeLevel.name} — Act{' '}
              {activeLevel.act}
            </span>
            <span className="text-xs text-slate-300">
              Earn Chaos & Super Emeralds purely by finding Giant Rings in-level — all Emerald cheats & level skips disabled!
            </span>
          </div>
          {onResetCampaign && (
            <button
              onClick={onResetCampaign}
              className="px-3 py-1.5 text-xs font-semibold bg-rose-600/25 hover:bg-rose-600/40 text-rose-200 border border-rose-500/40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              New Game (Reset Campaign Run)
            </button>
          )}
        </div>
      )}

      {/* Top Stage Controls & Character / Multiplayer Bar */}
      <div className="bg-[#131B2E] border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* Stage Picker */}
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] text-slate-400">
              {noCheatsMode ? 'Campaign Zone & Act (Locked Progression)' : 'Active Zone & Act'}
            </label>
            {noCheatsMode ? (
              <div className="mt-0.5 px-3 py-1.5 text-xs font-bold bg-[#0B0F19] border border-emerald-500/40 rounded-lg text-emerald-300">
                {activeLevel.name} — Act {activeLevel.act}
              </div>
            ) : (
              <select
                value={activeLevel.id}
                onChange={(e) => {
                  onSelectLevel(e.target.value);
                  e.currentTarget.blur();
                }}
                className="mt-0.5 px-3 py-1.5 text-xs font-semibold bg-[#0B0F19] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {levels.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.id === 'broken-test-01'
                      ? 'Broken Test 01'
                      : lvl.id === 'mystic-caverns-act-2' && !lvl.name.includes('(Broken)')
                        ? `${lvl.name} (Broken) — Act ${lvl.act}`
                        : `${lvl.name} — Act ${lvl.act}`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Player 1 Character Selector */}
          <div>
            <label className="block text-[11px] text-slate-400">Player 1 (WASD + Space)</label>
            <div className="mt-0.5 flex items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
              {(['sonic', 'tails', 'knuckles', 'mighty', 'ray'] as CharacterId[]).map((cid) => (
                <button
                  key={cid}
                  onClick={() => onChangeP1Character(cid)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded capitalize transition-colors cursor-pointer ${
                    p1Character === cid
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cid}
                </button>
              ))}
            </div>
          </div>

          {/* Player 2 Character Selector (Visible unless Solo / No Tails mode is active) */}
          {multiplayerMode !== 'single' ? (
            <div>
              <label className="block text-[11px] text-slate-400">
                Player 2 (Arrows + Enter)
              </label>
              <div className="mt-0.5 flex items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
                {(['sonic', 'tails', 'knuckles', 'mighty', 'ray'] as CharacterId[]).map((cid) => (
                  <button
                    key={cid}
                    onClick={() => onChangeP2Character(cid)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded capitalize transition-colors cursor-pointer ${
                      p2Character === cid
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cid}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="hidden sm:flex flex-col justify-center px-3 py-1 bg-[#0B0F19]/60 border border-slate-800/60 rounded-lg">
              <span className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">Partner (Tails)</span>
              <span className="text-xs text-slate-400 font-medium">Disabled (Solo Mode)</span>
            </div>
          )}
        </div>

        {/* Local Multiplayer Mode & Viewport Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
            {(
              [
                ['single', 'Solo (No Tails)'],
                ['solo_ai', '1P + AI Partner'],
                ['coop_shared', '2P Co-op Shared'],
                ['coop_split', '2P Co-op Split'],
                ['versus_split', '2P Versus Race'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => onChangeMultiplayerMode(mode)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  multiplayerMode === mode
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(multiplayerMode === 'coop_split' || multiplayerMode === 'versus_split') && (
            <button
              onClick={() =>
                onChangeSplitOrientation(
                  splitOrientation === 'horizontal' ? 'vertical' : 'horizontal'
                )
              }
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              title="Toggle Horizontal vs Vertical Split-Screen"
            >
              {splitOrientation === 'horizontal' ? (
                <>
                  <SplitSquareVertical className="w-3.5 h-3.5 text-blue-400" />
                  <span>Top / Bottom</span>
                </>
              ) : (
                <>
                  <SplitSquareHorizontal className="w-3.5 h-3.5 text-blue-400" />
                  <span>Left / Right</span>
                </>
              )}
            </button>
          )}

          <div className="hidden xl:flex items-center gap-2 bg-[#0B0F19] px-2.5 py-1.5 rounded-lg border border-slate-800 text-[11px] text-slate-400">
            <Volume2 className="w-3.5 h-3.5 text-blue-400" />
            <span>SFX</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVol}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setSfxVol(v);
                soundFX.setSfxVolume(v);
              }}
              onPointerUp={(e) => e.currentTarget.blur()}
              className="w-16 accent-blue-500 cursor-pointer"
            />
          </div>

          <button
            onClick={() => setShowTouchControls((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              showTouchControls
                ? 'bg-blue-600/25 border-blue-500 text-blue-300'
                : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:text-white'
            }`}
            title="Toggle On-Screen Virtual Joystick & Jump Button"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>In-Screen Joystick</span>
          </button>

          {onChangeTargetFps && (
            <button
              type="button"
              onClick={() => onChangeTargetFps(targetFps === 60 ? 30 : 60)}
              className={`flex items-center gap-1 px-2.5 py-2 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                targetFps === 30
                  ? 'bg-amber-600/25 border-amber-500 text-amber-200'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-200 hover:border-blue-500/60'
              }`}
              title="Toggle 30 FPS / 60 FPS Frame Rate"
            >
              <span>{targetFps} FPS</span>
            </button>
          )}

          {onChangeGameSpeed && (
            <button
              type="button"
              onClick={() => onChangeGameSpeed(gameSpeed === 1 ? 1.2 : 1)}
              className={`flex items-center gap-1 px-2.5 py-2 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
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

          {onToggleParticles && (
            <button
              type="button"
              onClick={onToggleParticles}
              className={`flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                particlesEnabled
                  ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Toggle Visual Particles"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Particles: {particlesEnabled ? 'ON' : 'OFF'}</span>
            </button>
          )}

          {onToggleSfx && (
            <button
              type="button"
              onClick={onToggleSfx}
              className={`flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                sfxEnabled
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                  : 'bg-rose-600/20 border-rose-500/50 text-rose-300'
              }`}
              title="Toggle Sound Effects (SFX)"
            >
              {sfxEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>SFX: {sfxEnabled ? 'ON' : 'OFF'}</span>
            </button>
          )}

          {onChangeVisualQuality && (
            <button
              type="button"
              onClick={() => {
                const order: VisualQuality[] = ['low', 'normal', 'high', 'fancy'];
                const next = order[(order.indexOf(visualQuality) + 1) % order.length];
                onChangeVisualQuality(next);
              }}
              className="flex items-center gap-1 px-2.5 py-2 text-xs font-semibold bg-[#0B0F19] hover:bg-slate-800 text-purple-200 border border-purple-500/40 rounded-lg transition-colors cursor-pointer capitalize"
              title="Cycle Visual Quality (Low, Normal, High, Fancy)"
            >
              <span>Visuals: {visualQuality}</span>
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1 px-2.5 py-2 text-xs font-medium bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Open Options"
            >
              <Settings className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden sm:inline">Options</span>
            </button>
          )}

          <button
            onClick={() => setIsPaused((p) => !p)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            onClick={handleRestartStage}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart Act</span>
          </button>

          <button
            onClick={isFullscreen ? exitFullscreen : enterFullscreen}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              isFullscreen
                ? 'bg-amber-600/25 border-amber-500 text-amber-200'
                : 'bg-blue-600/20 hover:bg-blue-600/35 border-blue-500/40 text-blue-200'
            }`}
            title={isFullscreen ? 'Exit Fullscreen' : 'Play in Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>

          {!noCheatsMode && (
            <>
              {onExportStagePackage && (
                <button
                  onClick={() => onExportStagePackage(activeLevel.id)}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  title="Export Custom Stage + Edited Textures & Sounds"
                >
                  <Download className="w-3.5 h-3.5 text-blue-400" />
                  <span>Export Stage</span>
                </button>
              )}
              {onImportStagePackage && (
                <>
                  <button
                    onClick={() => stageFileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    title="Import Custom Stage + All Edited Textures & Sounds"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Import Stage</span>
                  </button>
                  <input
                    ref={stageFileInputRef}
                    type="file"
                    accept=".json,.stage.json"
                    onChange={handleImportStageFile}
                    className="hidden"
                  />
                </>
              )}
              <button
                onClick={onOpenEditor}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Stage</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main 60 FPS Game Canvas WITH IN-GAME HUD & IN-SCREEN CONTROLS */}
      <div
        ref={gameViewportRef}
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
          ref={canvasRef}
          width={960}
          height={520}
          style={isFullscreen ? { touchAction: 'none' } : undefined}
          className={
            isFullscreen
              ? 'w-full h-full max-w-full max-h-full object-contain block select-none touch-none rounded-lg shadow-2xl'
              : 'w-full h-auto block select-none'
          }
        />

        {/* In-Viewport Fullscreen / Exit Fullscreen Control */}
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

        {/* Floating Super / Hyper Transformation Trigger inside Game Viewport when ready */}
        {allEmeraldsCollected && hud.p1Rings >= 50 && !hud.p1IsSuper && (
          <button
            type="button"
            onClick={() => {
              manualSuperRequestRef.current = true;
            }}
            className={`absolute ${
              isFullscreen ? 'top-12' : 'top-3.5'
            } left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold rounded-lg shadow-xl border transition-transform hover:scale-105 cursor-pointer ${
              allSuperEmeraldsCollected
                ? 'bg-sky-400/95 hover:bg-sky-300 border-white text-slate-950'
                : 'bg-amber-400/95 hover:bg-amber-300 border-yellow-100 text-slate-950'
            }`}
            title="Press C / Shift or Click to Transform!"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Go {p1TransformName}! (Press C)</span>
          </button>
        )}

        {/* IN-SCREEN Left Analog Joystick & Right Jump Button */}
        {showTouchControls && !hud.actCleared && (
          <VirtualControlsOverlay
            onChange={(st) => {
              touchInputRef.current = st;
            }}
            onSpecialTrigger={() => {
              manualSuperRequestRef.current = true;
            }}
            showSuperButton={allEmeraldsCollected && hud.p1Rings >= 50 && !hud.p1IsSuper}
            superLabel={allSuperEmeraldsCollected ? 'HYPER' : 'SUPER'}
          />
        )}

        {/* Game Over Modal Overlay (0 Lives -> Restart from Start of Game with 0 Chaos Emeralds) */}
        {hud.gameOver && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-6 z-40">
            <div className="bg-[#131B2E] border-2 border-rose-500/70 rounded-2xl max-w-md w-full p-6 text-center space-y-5 shadow-2xl">
              <div className="inline-block px-4 py-1.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-mono font-bold uppercase tracking-widest">
                0 Lives Remaining
              </div>
              <div className="space-y-2">
                <h2 className="text-4xl font-black tracking-wider text-rose-500 font-display">
                  GAME OVER
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  You ran out of lives! Returning to the start of the game (<strong className="text-white">Emerald Mountains Zone — Act 1</strong>) with <strong className="text-emerald-400">3 Lives</strong> and <strong className="text-amber-400">no Chaos Emeralds</strong>.
                </p>
              </div>
              <button
                onClick={() => {
                  setHud((prev) => ({ ...prev, gameOver: false, p1Lives: 3 }));
                  onGameOver();
                  setRestartCounter((c) => c + 1);
                }}
                className="w-full py-3 px-4 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl transition-colors cursor-pointer shadow-lg"
              >
                Restart Game from Act 1 (3 Lives · 0 Chaos Emeralds)
              </button>
            </div>
          </div>
        )}

        {/* Act Clear / Victory Modal Overlay */}
        {hud.actCleared && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6 z-30">
            <div className="bg-[#131B2E] border border-slate-700 rounded-2xl max-w-md w-full p-6 text-center space-y-5 shadow-2xl">
              <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mx-auto text-amber-400">
                <Trophy className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-white">
                  {hud.winnerLabel || 'Act Clear!'}
                </h2>
                <p className="text-xs text-slate-400 font-mono">
                  Clear Time: {formatTimer(hud.elapsedMs)}
                </p>
              </div>

              <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-4 space-y-2 text-xs font-mono">
                <div className="flex justify-between text-slate-300">
                  <span>P1 ({CHARACTER_SPECS[p1Character].name}) Final Score</span>
                  <span className="text-white font-bold">{hud.p1Score} PTS</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>P1 Ring Bonus ({hud.p1Rings} × 100)</span>
                  <span className="text-yellow-400">+{hud.p1Rings * 100}</span>
                </div>
                <div className="border-t border-slate-800 my-2 pt-2 flex justify-between text-slate-300">
                  <span>P2 ({CHARACTER_SPECS[p2Character].name}) Final Score</span>
                  <span className="text-white font-bold">{hud.p2Score} PTS</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={handleRestartStage}
                  className="flex-1 py-2.5 px-4 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Play Again
                </button>
                <button
                  onClick={() => {
                    const idx = normalLevels.findIndex((l) => l.id === activeLevel.id);
                    let nextLvl: LevelData;
                    if (idx !== -1) {
                      nextLvl = normalLevels[(idx + 1) % normalLevels.length];
                    } else if (activeLevel.id === 'mystic-caverns-act-2') {
                      nextLvl =
                        normalLevels.find((l) => l.id === 'chemical-plant-act-1') ||
                        normalLevels[0];
                    } else {
                      nextLvl = normalLevels[0];
                    }
                    onClearCheckpointSession(nextLvl.id);
                    onSelectLevel(nextLvl.id);
                  }}
                  className="flex-1 py-2.5 px-4 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Next Act →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Character Physics, Super & Hyper Form Guide Strip */}
      <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
        {(['sonic', 'tails', 'knuckles', 'mighty', 'ray'] as CharacterId[]).map((cid) => {
          const spec = CHARACTER_SPECS[cid];
          const isP1 = p1Character === cid;
          const isP2 = p2Character === cid;
          return (
            <div
              key={cid}
              className={`p-3 rounded-lg border transition-colors ${
                isP1 || isP2
                  ? 'bg-[#0B0F19] border-slate-700'
                  : 'bg-[#0B0F19]/50 border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-white text-xs">
                  {spec.fullName}
                </span>
                <span className="text-slate-400 font-mono text-[10px]">
                  SPD {spec.topSpeed}
                </span>
              </div>
              <div className="text-blue-400 font-semibold text-[11px] mb-1">
                {spec.abilityName}
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">{spec.abilityDetails}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
