import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Circle,
  Clipboard,
  Compass,
  Copy,
  Download,
  Eraser,
  Grid,
  Hand,
  Layers,
  Link2,
  Magnet,
  MousePointer,
  PaintBucket,
  Palette,
  Pipette,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { TILE_SIZE } from '../engine/physicsEngine';
import { renderViewport } from '../engine/renderer';
import {
  CurvedCollisionMode,
  CurvedTerrainPiece,
  CurvedTerrainShape,
  CurvedVisualStyle,
  GimmickObject,
  GimmickType,
  LevelData,
  TilesetConfig,
  TileType,
} from '../types/engine';
import { BackgroundEditor } from './BackgroundEditor';

interface LevelEditorProps {
  levels: LevelData[];
  activeLevelId: string;
  tilesets: TilesetConfig[];
  onSelectLevel: (id: string) => void;
  onUpdateLevel: (updated: LevelData) => void;
  onCreateLevel: (newLevel: LevelData) => void;
  onDeleteLevel: (id: string) => void;
  onUndoAllEditorChanges?: () => void;
  onTestPlayLevel: () => void;
  onExportStagePackage: (levelId?: string) => void;
  onImportStagePackage: (rawJsonText: string) => void;
}

type EditorToolMode =
  | 'brush'
  | 'erase'
  | 'fill'
  | 'eyedropper'
  | 'select'
  | 'place_curve'
  | 'place_gimmick'
  | 'pan_camera'
  | 'ground_rect'
  | 'smart_water'
  | 'stamp_hill_up'
  | 'stamp_hill_down'
  | 'stamp_ring_arc'
  | 'stamp_loop_runway';

type EditorLayerMode = 'foreground' | 'background';

type PaletteCategory =
  | 'terrain'
  | 'curved'
  | 'classic_gimmicks'
  | 'background'
  | 'gimmicks'
  | 'items'
  | 'badniks'
  | 'custom';

interface TilePaletteItem {
  type: TileType;
  label: string;
  category: 'terrain' | 'background' | 'custom' | 'gimmicks' | 'items' | 'badniks';
  swatch: string;
}

interface CurvePresetTemplate {
  key: string;
  label: string;
  swatch: string;
  defaults: Omit<CurvedTerrainPiece, 'id' | 'x' | 'y'>;
}

interface GimmickPresetTemplate {
  type: GimmickType;
  label: string;
  desc: string;
  swatch: string;
  defaults: Omit<GimmickObject, 'id' | 'x' | 'y'>;
}

interface HistorySnapshot {
  grid: number[][];
  bgGrid?: number[][];
  curvedTiles: CurvedTerrainPiece[];
  gimmicks: GimmickObject[];
  p1Spawn: { x: number; y: number };
  p2Spawn: { x: number; y: number };
}

type TileLayerTag = 'fg' | 'bg';

interface ClipboardTileEntry {
  layer: TileLayerTag;
  col: number;
  row: number;
  tile: TileType;
}

function makeTileSelectionId(layer: TileLayerTag, col: number, row: number): string {
  return `tile:${layer}:${col},${row}`;
}

function parseTileSelectionId(
  id: string
): { layer: TileLayerTag; col: number; row: number } | null {
  if (!id.startsWith('tile:')) return null;
  const parts = id.split(':');
  if (parts.length !== 3) return null;
  const layer = parts[1] as TileLayerTag;
  if (layer !== 'fg' && layer !== 'bg') return null;
  const coords = parts[2].split(',');
  if (coords.length !== 2) return null;
  const col = Number(coords[0]);
  const row = Number(coords[1]);
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  return { layer, col, row };
}

function getBresenhamCells(
  c0: number,
  r0: number,
  c1: number,
  r1: number
): Array<{ col: number; row: number }> {
  const cells: Array<{ col: number; row: number }> = [];
  let x = c0;
  let y = r0;
  const dx = Math.abs(c1 - c0);
  const dy = Math.abs(r1 - r0);
  const sx = c0 < c1 ? 1 : -1;
  const sy = r0 < r1 ? 1 : -1;
  let err = dx - dy;
  let guard = 0;
  while (guard++ < 512) {
    cells.push({ col: x, row: y });
    if (x === c1 && y === r1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return cells;
}

function computeBoundedTileDelta(
  tiles: ClipboardTileEntry[],
  dCol: number,
  dRow: number,
  width: number,
  height: number
): { effDCol: number; effDRow: number } {
  if (tiles.length === 0) return { effDCol: dCol, effDRow: dRow };
  let minC = Infinity;
  let maxC = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const ot of tiles) {
    if (ot.col < minC) minC = ot.col;
    if (ot.col > maxC) maxC = ot.col;
    if (ot.row < minR) minR = ot.row;
    if (ot.row > maxR) maxR = ot.row;
  }
  return {
    effDCol: Math.max(-minC, Math.min(width - 1 - maxC, dCol)),
    effDRow: Math.max(-minR, Math.min(height - 1 - maxR, dRow)),
  };
}

const PALETTE_ITEMS: TilePaletteItem[] = [
  // Terrain
  { type: TileType.GROUND_TOP, label: 'Ground Top Cap', category: 'terrain', swatch: '#22C55E' },
  { type: TileType.GROUND_DEEP, label: 'Deep Soil Block', category: 'terrain', swatch: '#B45309' },
  { type: TileType.SLOPE_UP_LOW, label: '26° Slope Up (A)', category: 'terrain', swatch: '#16A34A' },
  { type: TileType.SLOPE_UP_HIGH, label: '26° Slope Up (B)', category: 'terrain', swatch: '#15803D' },
  { type: TileType.SLOPE_DOWN_HIGH, label: '26° Slope Down (A)', category: 'terrain', swatch: '#16A34A' },
  { type: TileType.SLOPE_DOWN_LOW, label: '26° Slope Down (B)', category: 'terrain', swatch: '#15803D' },
  { type: TileType.SLOPE_45_UP, label: '45° Steep Up', category: 'terrain', swatch: '#10B981' },
  { type: TileType.SLOPE_45_DOWN, label: '45° Steep Down', category: 'terrain', swatch: '#059669' },
  { type: TileType.PLATFORM, label: 'One-Way Platform', category: 'terrain', swatch: '#FACC15' },
  { type: TileType.ONE_WAY_DOOR, label: 'One-Way Door (3-Tall)', category: 'terrain', swatch: '#38BDF8' },
  { type: TileType.BREAKABLE_ROCK, label: 'Breakable Wall', category: 'terrain', swatch: '#B45309' },
  { type: TileType.DECO_WATERFALL, label: 'Waterfall Deco', category: 'terrain', swatch: '#0EA5E9' },
  { type: TileType.BG_BRICK, label: 'BG: Tower Brick (Behind)', category: 'terrain', swatch: '#334155' },
  { type: TileType.BG_PILLAR, label: 'BG: Stone Pillar (Behind)', category: 'terrain', swatch: '#475569' },

  // Background Tiles
  { type: TileType.BG_BRICK, label: 'BG: Tower Brick Wall', category: 'background', swatch: '#334155' },
  { type: TileType.BG_PILLAR, label: 'BG: Fluted Stone Pillar', category: 'background', swatch: '#475569' },
  { type: TileType.BG_WINDOW, label: 'BG: Tower Arch Window', category: 'background', swatch: '#0284C7' },
  { type: TileType.BG_LATTICE, label: 'BG: Girder Lattice', category: 'background', swatch: '#64748B' },
  { type: TileType.BG_FOLIAGE, label: 'BG: Emerald Foliage Wall', category: 'background', swatch: '#15803D' },
  { type: TileType.DECO_WATERFALL, label: 'BG: Cascading Waterfall', category: 'background', swatch: '#0EA5E9' },

  // 10 Blank White Blocks
  { type: TileType.CUSTOM_BLOCK_1, label: 'Blank White Block 1', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_2, label: 'Blank White Block 2', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_3, label: 'Blank White Block 3', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_4, label: 'Blank White Block 4', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_5, label: 'Blank White Block 5', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_6, label: 'Blank White Block 6', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_7, label: 'Blank White Block 7', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_8, label: 'Blank White Block 8', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_9, label: 'Blank White Block 9', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_10, label: 'Blank White Block 10', category: 'terrain', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_1, label: 'Blank White Block 1', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_2, label: 'Blank White Block 2', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_3, label: 'Blank White Block 3', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_4, label: 'Blank White Block 4', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_5, label: 'Blank White Block 5', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_6, label: 'Blank White Block 6', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_7, label: 'Blank White Block 7', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_8, label: 'Blank White Block 8', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_9, label: 'Blank White Block 9', category: 'custom', swatch: '#FFFFFF' },
  { type: TileType.CUSTOM_BLOCK_10, label: 'Blank White Block 10', category: 'custom', swatch: '#FFFFFF' },

  // Tile Gimmicks & Loops
  { type: TileType.MOVING_PLATFORM, label: 'Moving Platform ↔', category: 'gimmicks', swatch: '#22C55E' },
  { type: TileType.MOVING_PLATFORM_VERT, label: 'Elevator Platform ↕', category: 'gimmicks', swatch: '#10B981' },
  { type: TileType.SWINGING_PLATFORM, label: 'Swinging Platform ⛓', category: 'gimmicks', swatch: '#F59E0B' },
  { type: TileType.ONE_WAY_DOOR, label: 'One-Way Door (3-Tall)', category: 'gimmicks', swatch: '#38BDF8' },
  { type: TileType.LOOP_HEAD, label: '360° Loop-de-Loop', category: 'gimmicks', swatch: '#3B82F6' },
  { type: TileType.BOOSTER_RIGHT, label: 'Speed Booster →', category: 'gimmicks', swatch: '#EF4444' },
  { type: TileType.BOOSTER_LEFT, label: 'Speed Booster ←', category: 'gimmicks', swatch: '#F97316' },
  { type: TileType.SPRING_YELLOW, label: 'Yellow Spring ↑', category: 'gimmicks', swatch: '#EAB308' },
  { type: TileType.SPRING_RED, label: 'Red High Spring ↑', category: 'gimmicks', swatch: '#DC2626' },
  { type: TileType.SPRING_RIGHT, label: 'Side Spring →', category: 'gimmicks', swatch: '#F43F5E' },
  { type: TileType.SPRING_LEFT, label: 'Side Spring ←', category: 'gimmicks', swatch: '#FB7185' },
  { type: TileType.SPIKES_UP, label: 'Floor Spikes', category: 'gimmicks', swatch: '#CBD5E1' },
  { type: TileType.SPIKES_DOWN, label: 'Ceiling Spikes', category: 'gimmicks', swatch: '#94A3B8' },
  { type: TileType.GIMMICK_STALACTITE, label: 'Mystic: Falling Stalactite', category: 'gimmicks', swatch: '#A855F7' },
  { type: TileType.GIMMICK_ACID_POOL, label: 'Chemical: Boiling Acid Pool', category: 'gimmicks', swatch: '#0EA5E9' },
  { type: TileType.GIMMICK_STEAM_VENT, label: 'Chemical: Steam Vent ↑', category: 'gimmicks', swatch: '#E0F2FE' },
  { type: TileType.GIMMICK_TUBE_ENTRY, label: 'Chemical: Travel Tube Intake', category: 'gimmicks', swatch: '#38BDF8' },
  { type: TileType.GIMMICK_TUBE_EXIT, label: 'Chemical: Travel Tube Exit', category: 'gimmicks', swatch: '#7DD3FC' },
  { type: TileType.LAVA, label: 'Marble Zone Lava', category: 'gimmicks', swatch: '#EA580C' },
  { type: TileType.GIMMICK_BUMPER, label: 'Emerald: Pinball Star Bumper', category: 'gimmicks', swatch: '#EF4444' },
  { type: TileType.GIMMICK_DASH_RING, label: 'Emerald: Rainbow Dash Ring', category: 'gimmicks', swatch: '#38BDF8' },
  { type: TileType.GIMMICK_CRUSHER, label: 'Marble: Stomping Crusher', category: 'gimmicks', swatch: '#A855F7' },
  { type: TileType.GIMMICK_LAVA_GEYSER, label: 'Marble: Erupting Lava Geyser', category: 'gimmicks', swatch: '#F97316' },
  { type: TileType.GIMMICK_LAVA_SHOOTER_LEFT, label: 'Starlight: Wall Lava Shooter ←', category: 'gimmicks', swatch: '#EA580C' },
  { type: TileType.GIMMICK_LAVA_SHOOTER_RIGHT, label: 'Starlight: Wall Lava Shooter →', category: 'gimmicks', swatch: '#FB923C' },
  { type: TileType.GIMMICK_CONVEYOR_RIGHT, label: 'Starlight: Conveyor Belt →', category: 'gimmicks', swatch: '#38BDF8' },
  { type: TileType.GIMMICK_CONVEYOR_LEFT, label: 'Starlight: Conveyor Belt ←', category: 'gimmicks', swatch: '#0284C7' },
  { type: TileType.GIMMICK_UPDRAFT, label: 'Hill Top: Wind Updraft Fan ↑', category: 'gimmicks', swatch: '#7DD3FC' },
  { type: TileType.GIMMICK_TELEPORT_ORB, label: 'Hill Top: Cloud Warp Cannon', category: 'gimmicks', swatch: '#2563EB' },

  // Collectibles & Spawns
  { type: TileType.RING, label: 'Golden Ring', category: 'items', swatch: '#FACC15' },
  { type: TileType.MONITOR_1UP, label: 'Monitor: 1-UP Extra Life', category: 'items', swatch: '#22C55E' },
  { type: TileType.MONITOR_RING, label: 'Monitor: +10 Rings', category: 'items', swatch: '#FDE047' },
  { type: TileType.MONITOR_SPEED, label: 'Monitor: Speed Shoes', category: 'items', swatch: '#EF4444' },
  { type: TileType.MONITOR_SHIELD, label: 'Monitor: Blue Shield', category: 'items', swatch: '#60A5FA' },
  { type: TileType.MONITOR_FLAME, label: 'Monitor: Flame Shield', category: 'items', swatch: '#F97316' },
  { type: TileType.MONITOR_LIGHTNING, label: 'Monitor: Lightning Shield', category: 'items', swatch: '#38BDF8' },
  { type: TileType.MONITOR_BUBBLE, label: 'Monitor: Bubble Shield', category: 'items', swatch: '#34D399' },
  { type: TileType.MONITOR_INVINCIBILITY, label: 'Monitor: Invincibility', category: 'items', swatch: '#FACC15' },
  { type: TileType.MONITOR_EGGMAN, label: 'Monitor: Eggman Trap', category: 'items', swatch: '#DC2626' },
  { type: TileType.MONITOR_SWAP, label: 'Monitor: Teleport Swap', category: 'items', swatch: '#A855F7' },
  { type: TileType.MONITOR_SUPER, label: 'Monitor: Super "S" Form', category: 'items', swatch: '#FDE047' },
  { type: TileType.GIANT_RING, label: 'Special Stage Giant Ring', category: 'items', swatch: '#F59E0B' },
  { type: TileType.CHECKPOINT, label: 'Star Post Checkpoint', category: 'items', swatch: '#60A5FA' },
  { type: TileType.GOAL_POST, label: 'Goal Signpost', category: 'items', swatch: '#2563EB' },
  { type: TileType.SPAWN_P1, label: 'P1 Start Spawn', category: 'items', swatch: '#3B82F6' },
  { type: TileType.SPAWN_P2, label: 'P2 Start Spawn', category: 'items', swatch: '#F59E0B' },

  // Badniks & Bosses
  { type: TileType.BADNIK_MOTOBUG, label: 'Motobug Patrol', category: 'badniks', swatch: '#DC2626' },
  { type: TileType.BADNIK_BUZZ, label: 'Buzz Bomber Flyer', category: 'badniks', swatch: '#2563EB' },
  { type: TileType.BADNIK_CRAB, label: 'Crabmeat Guard', category: 'badniks', swatch: '#F43F5E' },
  { type: TileType.BADNIK_CHOPPER, label: 'Emerald Act 2: Chopper Piranha', category: 'badniks', swatch: '#F97316' },
  { type: TileType.BADNIK_CATERKILLER, label: 'Marble: Spiked Caterkiller', category: 'badniks', swatch: '#EC4899' },
  { type: TileType.BADNIK_BATBRAIN, label: 'Marble: Swooping Batbrain', category: 'badniks', swatch: '#6366F1' },
  { type: TileType.BADNIK_ORBINAUT, label: 'Starlight: Spike Orbinaut', category: 'badniks', swatch: '#0EA5E9' },
  { type: TileType.BADNIK_BOMB, label: 'Starlight: Walking Bomb', category: 'badniks', swatch: '#EF4444' },
  { type: TileType.BADNIK_SPINY, label: 'Hill Top: Mortar Spiny', category: 'badniks', swatch: '#0284C7' },
  { type: TileType.BOSS_EGGMAN, label: 'Boss: Emerald Eggman Wrecker (Act 2)', category: 'badniks', swatch: '#EF4444' },
  { type: TileType.BOSS_MARBLE, label: 'Boss: Marble Magma Dropper (Act 2)', category: 'badniks', swatch: '#F97316' },
  { type: TileType.BOSS_STARLIGHT, label: 'Boss: Starlight Cyber Laser (Act 2)', category: 'badniks', swatch: '#38BDF8' },
  { type: TileType.BOSS_HILLTOP, label: 'Boss: Hill Top Pyro-Sub (Act 2)', category: 'badniks', swatch: '#DC2626' },
  { type: TileType.BOSS_CHEMICAL, label: 'Boss: Chemical Slime-Crusher Mech (Act 2)', category: 'badniks', swatch: '#0EA5E9' },
  { type: TileType.BOSS_MYSTIC, label: 'Boss: Mystic Egg Drill-Crusher (Act 2)', category: 'badniks', swatch: '#A855F7' },
  { type: TileType.BOSS_SILVER_SONIC, label: 'Death Egg: Silver Sonic Boss', category: 'badniks', swatch: '#CBD5E1' },
  { type: TileType.BOSS_DEATH_EGG_ROBOT, label: 'Death Egg: Final Mecha Boss', category: 'badniks', swatch: '#FACC15' },
];

const CURVE_PRESETS: CurvePresetTemplate[] = [
  {
    key: 'full_circle',
    label: 'Full Circle Platform',
    swatch: '#22C55E',
    defaults: {
      shape: 'circle',
      radius: 64,
      thickness: 0,
      startDeg: 0,
      endDeg: 360,
      rotationDeg: 0,
      concave: false,
      collisionMode: 'solid',
      style: 'terrain',
      layer: 'fg',
    },
  },
  {
    key: 'semicircle_hill',
    label: 'Semicircle Hill (Convex)',
    swatch: '#10B981',
    defaults: {
      shape: 'semicircle',
      radius: 96,
      thickness: 0,
      startDeg: 180,
      endDeg: 360,
      rotationDeg: 0,
      concave: false,
      collisionMode: 'solid',
      style: 'terrain',
      layer: 'fg',
    },
  },
  {
    key: 'half_pipe',
    label: 'Half-Pipe Bowl (Concave)',
    swatch: '#38BDF8',
    defaults: {
      shape: 'semicircle',
      radius: 112,
      thickness: 24,
      startDeg: 0,
      endDeg: 180,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'inner_concave',
      style: 'checkered',
      layer: 'fg',
    },
  },
  {
    key: 'quarter_pipe_br',
    label: 'Quarter-Pipe Ramp →↑',
    swatch: '#0EA5E9',
    defaults: {
      shape: 'quarter_circle',
      radius: 96,
      thickness: 24,
      startDeg: 0,
      endDeg: 90,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'inner_concave',
      style: 'terrain',
      layer: 'fg',
    },
  },
  {
    key: 'quarter_pipe_bl',
    label: 'Quarter-Pipe Ramp ↑←',
    swatch: '#0284C7',
    defaults: {
      shape: 'quarter_circle',
      radius: 96,
      thickness: 24,
      startDeg: 90,
      endDeg: 180,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'inner_concave',
      style: 'terrain',
      layer: 'fg',
    },
  },
  {
    key: 'curved_slope_up',
    label: 'Curved Slope Up ↗',
    swatch: '#34D399',
    defaults: {
      shape: 'curved_slope',
      radius: 112,
      radiusY: 64,
      thickness: 24,
      startDeg: 0,
      endDeg: 90,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'inner_concave',
      style: 'terrain',
      layer: 'fg',
    },
  },
  {
    key: 'curved_slope_down',
    label: 'Curved Slope Down ↘',
    swatch: '#059669',
    defaults: {
      shape: 'curved_slope',
      radius: 112,
      radiusY: 64,
      thickness: 24,
      startDeg: 90,
      endDeg: 180,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'inner_concave',
      style: 'terrain',
      layer: 'fg',
    },
  },
  {
    key: 'curved_wall',
    label: 'Curved Wall',
    swatch: '#F59E0B',
    defaults: {
      shape: 'curved_wall',
      radius: 80,
      thickness: 24,
      startDeg: -75,
      endDeg: 75,
      rotationDeg: 0,
      concave: false,
      collisionMode: 'solid',
      style: 'brick',
      layer: 'fg',
    },
  },
  {
    key: 'curved_ceiling',
    label: 'Curved Ceiling Arch',
    swatch: '#A855F7',
    defaults: {
      shape: 'curved_ceiling',
      radius: 112,
      thickness: 24,
      startDeg: 180,
      endDeg: 360,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'inner_concave',
      style: 'metal',
      layer: 'fg',
    },
  },
  {
    key: 'loop_360_physical',
    label: '360° Physical Loop',
    swatch: '#2563EB',
    defaults: {
      shape: 'loop_360',
      radius: 112,
      thickness: 22,
      startDeg: 0,
      endDeg: 360,
      rotationDeg: 0,
      concave: true,
      collisionMode: 'loop_physical',
      style: 'checkered',
      layer: 'fg',
    },
  },
  {
    key: 'custom_arc_bridge',
    label: 'Custom One-Way Arc',
    swatch: '#FACC15',
    defaults: {
      shape: 'arc',
      radius: 96,
      thickness: 20,
      startDeg: 210,
      endDeg: 330,
      rotationDeg: 0,
      concave: false,
      collisionMode: 'one_way_top',
      style: 'metal',
      layer: 'fg',
    },
  },
];

const CLASSIC_GIMMICK_PRESETS: GimmickPresetTemplate[] = [
  {
    type: 'water_zone',
    label: 'Water Zone (Hydro Physics)',
    desc: 'Buoyancy, slow drag, splash droplets & 30s oxygen countdown.',
    swatch: '#0EA5E9',
    defaults: {
      type: 'water_zone',
      width: 288,
      height: 160,
      rotationDeg: 0,
      waterCurrentVx: 0,
      buoyancy: 0.35,
      waterTint: '#0284C7',
      breatheTimeSec: 30,
    },
  },
  {
    type: 'collapsing_ledge',
    label: 'Collapsing Ledge',
    desc: 'Sequential crumbling segments that fall after step-on & respawn.',
    swatch: '#B45309',
    defaults: {
      type: 'collapsing_ledge',
      width: 192,
      height: 28,
      rotationDeg: 0,
      segments: 6,
      collapseDelayFrames: 18,
      respawnFrames: 220,
    },
  },
  {
    type: 'seesaw',
    label: 'Star Light Seesaw',
    desc: 'Tilts dynamically under Sonic’s weight and launches upward.',
    swatch: '#FACC15',
    defaults: {
      type: 'seesaw',
      width: 160,
      height: 24,
      rotationDeg: 0,
      power: 11.5,
    },
  },
  {
    type: 'spinning_barrel',
    label: 'Carnival Spinning Barrel',
    desc: 'Ride & press Up/Down to pump vertical oscillation momentum.',
    swatch: '#EF4444',
    defaults: {
      type: 'spinning_barrel',
      width: 64,
      height: 64,
      rotationDeg: 0,
      speed: 0.055,
      amplitude: 56,
    },
  },
  {
    type: 'launch_cannon',
    label: 'Launch Barrel Cannon',
    desc: 'Loads Sonic in, sweeps or holds aim angle, fires on Jump.',
    swatch: '#64748B',
    defaults: {
      type: 'launch_cannon',
      width: 56,
      height: 56,
      rotationDeg: 0,
      power: 15,
      autoSweep: true,
      minDeg: -135,
      maxDeg: -45,
      speed: 1.8,
    },
  },
  {
    type: 'pulley_handle',
    label: 'Pulley Zip-Rail Handle',
    desc: 'Overhead handle carrying Sonic along rotatable angled zip-rail.',
    swatch: '#38BDF8',
    defaults: {
      type: 'pulley_handle',
      width: 48,
      height: 48,
      rotationDeg: 0,
      length: 220,
      speed: 6.2,
    },
  },
  {
    type: 'bouncy_mushroom',
    label: 'Bouncy Mushroom Cap',
    desc: 'Squash-and-stretch elastic spring cap angled by Rotation.',
    swatch: '#EC4899',
    defaults: {
      type: 'bouncy_mushroom',
      width: 72,
      height: 44,
      rotationDeg: 0,
      power: 13.5,
    },
  },
  {
    type: 'gravity_flip',
    label: 'Anti-Gravity Flip Zone',
    desc: 'Inverts/toggles gravity so Sonic runs & jumps on ceilings.',
    swatch: '#A855F7',
    defaults: {
      type: 'gravity_flip',
      width: 128,
      height: 160,
      rotationDeg: 0,
      gravityDir: 0,
    },
  },
];

function getCurveEndpoints(p: CurvedTerrainPiece): {
  start: { x: number; y: number };
  end: { x: number; y: number };
} {
  const rx = Math.max(12, p.radius);
  const ry = Math.max(12, p.radiusY ?? p.radius);
  const isConcave =
    p.concave ||
    p.collisionMode === 'inner_concave' ||
    p.collisionMode === 'loop_physical';
  const effectiveR = p.thickness > 0 && isConcave ? Math.max(12, rx - p.thickness) : rx;
  const effectiveRy = p.thickness > 0 && isConcave ? Math.max(12, ry - p.thickness) : ry;
  const rotRad = ((p.rotationDeg || 0) * Math.PI) / 180;
  const sRad = ((p.startDeg ?? 0) * Math.PI) / 180 + rotRad;
  const eRad = ((p.endDeg ?? 360) * Math.PI) / 180 + rotRad;
  return {
    start: { x: p.x + Math.cos(sRad) * effectiveR, y: p.y + Math.sin(sRad) * effectiveRy },
    end: { x: p.x + Math.cos(eRad) * effectiveR, y: p.y + Math.sin(eRad) * effectiveRy },
  };
}

type SlopeStyleMode = 'auto' | 'gentle26' | 'steep45';

interface SmartSlopeCell {
  col: number;
  row: number;
  tile: TileType;
  isFill?: boolean;
}

function isSlopeGroundTile(t: number | undefined): boolean {
  if (t === undefined) return false;
  return (
    t === TileType.GROUND_TOP ||
    t === TileType.GROUND_DEEP ||
    t === TileType.BREAKABLE_ROCK ||
    (t >= TileType.SLOPE_UP_LOW && t <= TileType.SLOPE_45_DOWN) ||
    (t >= TileType.CUSTOM_BLOCK_1 && t <= TileType.CUSTOM_BLOCK_10)
  );
}

function computeSmartSlopeCells(
  startCol: number,
  startRow: number,
  endCol: number,
  endRow: number,
  dir: 'up' | 'down',
  grid: number[][],
  height: number,
  width: number,
  slopeStyle: SlopeStyleMode
): SmartSlopeCell[] {
  const results: SmartSlopeCell[] = [];
  const placedMap = new Map<string, SmartSlopeCell>();
  const putCell = (col: number, row: number, tile: TileType, isFill = false) => {
    if (col < 0 || col >= width || row < 0 || row >= height) return;
    placedMap.set(`${col},${row}`, { col, row, tile, isFill });
  };

  const addDeepFillUnder = (col: number, surfaceRow: number) => {
    for (let r = surfaceRow + 1; r < Math.min(height, surfaceRow + 7); r++) {
      const existing = grid[r]?.[col];
      if (r === surfaceRow + 1 && existing === TileType.GROUND_TOP) {
        putCell(col, r, TileType.GROUND_DEEP, true);
        continue;
      }
      if (isSlopeGroundTile(existing)) {
        break;
      }
      putCell(col, r, TileType.GROUND_DEEP, true);
    }
  };

  const isSingleClick = startCol === endCol && startRow === endRow;

  if (isSingleClick) {
    const col = startCol;
    const row = startRow;
    const leftSame = grid[row]?.[col - 1];
    const leftBelow = grid[row + 1]?.[col - 1];
    const leftAbove = grid[row - 1]?.[col - 1];
    const rightSame = grid[row]?.[col + 1];
    const rightAbove = grid[row - 1]?.[col + 1];
    const rightBelow = grid[row + 1]?.[col + 1];

    if (dir === 'up') {
      // Context-aware single tile continuation if adjacent to an existing Up slope
      if (
        slopeStyle === 'steep45' &&
        (leftBelow === TileType.SLOPE_45_UP || rightAbove === TileType.SLOPE_45_UP)
      ) {
        putCell(col, row, TileType.SLOPE_45_UP);
        addDeepFillUnder(col, row);
      } else if (slopeStyle === 'auto' && leftBelow === TileType.SLOPE_45_UP) {
        putCell(col, row, TileType.SLOPE_45_UP);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && leftSame === TileType.SLOPE_UP_LOW) {
        putCell(col, row, TileType.SLOPE_UP_HIGH);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && leftBelow === TileType.SLOPE_UP_HIGH) {
        putCell(col, row, TileType.SLOPE_UP_LOW);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && rightSame === TileType.SLOPE_UP_HIGH) {
        putCell(col, row, TileType.SLOPE_UP_LOW);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && rightAbove === TileType.SLOPE_UP_LOW) {
        putCell(col, row, TileType.SLOPE_UP_HIGH);
        addDeepFillUnder(col, row);
      } else if (slopeStyle === 'steep45') {
        for (let i = 0; i < 3; i++) {
          putCell(col + i, row - i, TileType.SLOPE_45_UP);
          addDeepFillUnder(col + i, row - i);
        }
      } else {
        // Fresh 2-step gentle 26deg hill up (4 tiles wide, 2 tiles climb)
        let cx = col;
        let cy = row;
        for (let i = 0; i < 2; i++) {
          putCell(cx, cy, TileType.SLOPE_UP_LOW);
          putCell(cx + 1, cy, TileType.SLOPE_UP_HIGH);
          addDeepFillUnder(cx, cy);
          addDeepFillUnder(cx + 1, cy);
          cx += 2;
          cy -= 1;
        }
      }
    } else {
      // dir === 'down'
      if (
        slopeStyle === 'steep45' &&
        (leftAbove === TileType.SLOPE_45_DOWN || rightBelow === TileType.SLOPE_45_DOWN)
      ) {
        putCell(col, row, TileType.SLOPE_45_DOWN);
        addDeepFillUnder(col, row);
      } else if (slopeStyle === 'auto' && leftAbove === TileType.SLOPE_45_DOWN) {
        putCell(col, row, TileType.SLOPE_45_DOWN);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && leftSame === TileType.SLOPE_DOWN_HIGH) {
        putCell(col, row, TileType.SLOPE_DOWN_LOW);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && leftAbove === TileType.SLOPE_DOWN_LOW) {
        putCell(col, row, TileType.SLOPE_DOWN_HIGH);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && rightSame === TileType.SLOPE_DOWN_LOW) {
        putCell(col, row, TileType.SLOPE_DOWN_HIGH);
        addDeepFillUnder(col, row);
      } else if (slopeStyle !== 'steep45' && rightBelow === TileType.SLOPE_DOWN_HIGH) {
        putCell(col, row, TileType.SLOPE_DOWN_LOW);
        addDeepFillUnder(col, row);
      } else if (slopeStyle === 'steep45') {
        for (let i = 0; i < 3; i++) {
          putCell(col + i, row + i, TileType.SLOPE_45_DOWN);
          addDeepFillUnder(col + i, row + i);
        }
      } else {
        let cx = col;
        let cy = row;
        for (let i = 0; i < 2; i++) {
          putCell(cx, cy, TileType.SLOPE_DOWN_HIGH);
          putCell(cx + 1, cy, TileType.SLOPE_DOWN_LOW);
          addDeepFillUnder(cx, cy);
          addDeepFillUnder(cx + 1, cy);
          cx += 2;
          cy += 1;
        }
      }
    }
  } else {
    // Dragged continuous slope across minC..maxC
    const minC = Math.min(startCol, endCol);
    const maxC = Math.max(startCol, endCol);
    const run = Math.max(1, maxC - minC);
    const rise = Math.abs(endRow - startRow);
    const useSteep =
      slopeStyle === 'steep45' || (slopeStyle === 'auto' && rise / run >= 0.72);
    const leftStartRow =
      dir === 'up' ? Math.max(startRow, endRow) : Math.min(startRow, endRow);

    for (let i = 0; i <= maxC - minC; i++) {
      const c = minC + i;
      const r = useSteep
        ? dir === 'up'
          ? leftStartRow - i
          : leftStartRow + i
        : dir === 'up'
        ? leftStartRow - Math.floor(i / 2)
        : leftStartRow + Math.floor(i / 2);

      let tile: TileType;
      if (useSteep) {
        tile = dir === 'up' ? TileType.SLOPE_45_UP : TileType.SLOPE_45_DOWN;
      } else if (dir === 'up') {
        tile = i % 2 === 0 ? TileType.SLOPE_UP_LOW : TileType.SLOPE_UP_HIGH;
      } else {
        tile = i % 2 === 0 ? TileType.SLOPE_DOWN_HIGH : TileType.SLOPE_DOWN_LOW;
      }
      putCell(c, r, tile);
      addDeepFillUnder(c, r);
    }
  }

  for (const item of placedMap.values()) {
    results.push(item);
  }
  return results;
}

const CurvePreviewSvg: React.FC<{
  piece: Omit<CurvedTerrainPiece, 'id' | 'x' | 'y'>;
  size?: number;
  showEndpoints?: boolean;
}> = ({ piece, size = 40, showEndpoints = false }) => {
  const rxRaw = Math.max(12, piece.radius || 64);
  const ryRaw = Math.max(12, piece.radiusY ?? rxRaw);
  const maxDim = Math.max(rxRaw, ryRaw, 16);
  const scale = 34 / maxDim;
  const rx = rxRaw * scale;
  const ry = ryRaw * scale;
  const thick = piece.thickness > 0 ? Math.min(Math.min(rx, ry) - 4, piece.thickness * scale) : 0;
  const isConcave =
    piece.concave ||
    piece.collisionMode === 'inner_concave' ||
    piece.collisionMode === 'loop_physical';

  const startDeg = piece.startDeg ?? 0;
  const endDeg = piece.endDeg ?? 360;
  const span = Math.abs(endDeg - startDeg);
  const isFullCircle = span >= 359;
  const rotDeg = piece.rotationDeg || 0;

  const sRad = (startDeg * Math.PI) / 180;
  const eRad = (endDeg * Math.PI) / 180;
  const largeArc = span > 180 ? 1 : 0;

  const ox1 = Math.cos(sRad) * rx;
  const oy1 = Math.sin(sRad) * ry;
  const ox2 = Math.cos(eRad) * rx;
  const oy2 = Math.sin(eRad) * ry;

  const irx = Math.max(3, rx - thick);
  const iry = Math.max(3, ry - thick);
  const ix1 = Math.cos(sRad) * irx;
  const iy1 = Math.sin(sRad) * iry;
  const ix2 = Math.cos(eRad) * irx;
  const iy2 = Math.sin(eRad) * iry;

  const fill = piece.fillColor || '#92400E';
  const trim = piece.topColor || '#22C55E';

  let fillPath = '';
  let trimPath = '';

  if (isFullCircle) {
    if (thick > 0) {
      fillPath = [
        `M ${rx} 0 A ${rx} ${ry} 0 1 0 ${-rx} 0 A ${rx} ${ry} 0 1 0 ${rx} 0 Z`,
        `M ${irx} 0 A ${irx} ${iry} 0 1 1 ${-irx} 0 A ${irx} ${iry} 0 1 1 ${irx} 0 Z`,
      ].join(' ');
    } else {
      fillPath = `M ${rx} 0 A ${rx} ${ry} 0 1 0 ${-rx} 0 A ${rx} ${ry} 0 1 0 ${rx} 0 Z`;
    }
    const trx = thick > 0 && isConcave ? irx : rx;
    const try_ = thick > 0 && isConcave ? iry : ry;
    trimPath = `M ${trx} 0 A ${trx} ${try_} 0 1 0 ${-trx} 0 A ${trx} ${try_} 0 1 0 ${trx} 0`;
  } else if (thick > 0) {
    fillPath = `M ${ox1} ${oy1} A ${rx} ${ry} 0 ${largeArc} 1 ${ox2} ${oy2} L ${ix2} ${iy2} A ${irx} ${iry} 0 ${largeArc} 0 ${ix1} ${iy1} Z`;
    if (isConcave) {
      trimPath = `M ${ix1} ${iy1} A ${irx} ${iry} 0 ${largeArc} 1 ${ix2} ${iy2}`;
    } else {
      trimPath = `M ${ox1} ${oy1} A ${rx} ${ry} 0 ${largeArc} 1 ${ox2} ${oy2}`;
    }
  } else {
    fillPath = `M 0 0 L ${ox1} ${oy1} A ${rx} ${ry} 0 ${largeArc} 1 ${ox2} ${oy2} Z`;
    trimPath = `M ${ox1} ${oy1} A ${rx} ${ry} 0 ${largeArc} 1 ${ox2} ${oy2}`;
  }

  const endDotR = thick > 0 && isConcave ? irx : rx;
  const endDotRy = thick > 0 && isConcave ? iry : ry;
  const sxPt = Math.cos(sRad) * endDotR;
  const syPt = Math.sin(sRad) * endDotRy;
  const exPt = Math.cos(eRad) * endDotR;
  const eyPt = Math.sin(eRad) * endDotRy;

  return (
    <svg
      width={size}
      height={size}
      viewBox="-44 -44 88 88"
      className="shrink-0 overflow-visible"
    >
      <g transform={`rotate(${rotDeg})`}>
        <path
          d={fillPath}
          fill={fill}
          fillOpacity={0.85}
          fillRule="evenodd"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={1.5}
        />
        <path
          d={trimPath}
          fill="none"
          stroke={piece.collisionMode === 'loop_physical' ? '#38BDF8' : trim}
          strokeWidth={showEndpoints ? 3.2 : 2.6}
          strokeLinecap="round"
        />
        {showEndpoints && (
          <>
            <line x1={-5} y1={0} x2={5} y2={0} stroke="#FACC15" strokeWidth={1.4} />
            <line x1={0} y1={-5} x2={0} y2={5} stroke="#FACC15" strokeWidth={1.4} />
            {!isFullCircle && (
              <>
                <circle cx={sxPt} cy={syPt} r={3.6} fill="#22C55E" stroke="#0B0F19" strokeWidth={1.2} />
                <circle cx={exPt} cy={eyPt} r={3.6} fill="#38BDF8" stroke="#0B0F19" strokeWidth={1.2} />
              </>
            )}
          </>
        )}
      </g>
    </svg>
  );
};

export const LevelEditor: React.FC<LevelEditorProps> = ({
  levels,
  activeLevelId,
  tilesets,
  onSelectLevel,
  onUpdateLevel,
  onCreateLevel,
  onDeleteLevel,
  onUndoAllEditorChanges,
  onTestPlayLevel,
  onExportStagePackage,
  onImportStagePackage,
}) => {
  const activeLevel = levels.find((l) => l.id === activeLevelId) || levels[0];
  const activeTileset =
    tilesets.find((t) => t.id === activeLevel.tilesetId) || tilesets[0];

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedTile, setSelectedTile] = useState<TileType>(TileType.GROUND_TOP);
  const [selectedCurvePresetKey, setSelectedCurvePresetKey] = useState<string>('quarter_pipe_br');
  const [selectedGimmickType, setSelectedGimmickType] = useState<GimmickType>('water_zone');
  const [toolMode, setToolMode] = useState<EditorToolMode>('brush');
  const [slopeStyle, setSlopeStyle] = useState<SlopeStyleMode>('auto');
  const [lockCircleAspect, setLockCircleAspect] = useState<boolean>(false);
  const [editorLayer, setEditorLayer] = useState<EditorLayerMode>('foreground');
  const [swipeToPlaceMode, setSwipeToPlaceMode] = useState<boolean>(true);
  const [cameraZoom, setCameraZoom] = useState<number>(1.0);
  const [fastPan, setFastPan] = useState<boolean>(false);
  const [snapSize, setSnapSize] = useState<number>(16); // 32 | 16 | 0 (Off)
  const [activeCategory, setActiveCategory] = useState<PaletteCategory>('terrain');
  const [paletteSearch, setPaletteSearch] = useState<string>('');
  const [camX, setCamX] = useState<number>(440);
  const [camY, setCamY] = useState<number>(
    Math.max(200, (activeLevel.p1Spawn?.y || 20) * TILE_SIZE - 40)
  );
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [confirmUndoAllLevels, setConfirmUndoAllLevels] = useState<boolean>(false);

  const draftLevelRef = useRef<LevelData>(activeLevel);
  draftLevelRef.current = activeLevel;

  // Selection, Marquee, Drag-Move & Clipboard State
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboardObjects, setClipboardObjects] = useState<{
    curves: CurvedTerrainPiece[];
    gimmicks: GimmickObject[];
    tiles: ClipboardTileEntry[];
  } | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);

  // Undo / Redo History Stacks (per level)
  const historyRef = useRef<{ stack: HistorySnapshot[]; index: number; levelId: string }>({
    stack: [],
    index: -1,
    levelId: activeLevel.id,
  });
  const [historyMeta, setHistoryMeta] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });

  const makeSnapshot = useCallback((lvl: LevelData): HistorySnapshot => {
    return {
      grid: lvl.grid.map((r) => [...r]),
      bgGrid: lvl.bgGrid ? lvl.bgGrid.map((r) => [...r]) : undefined,
      curvedTiles: JSON.parse(JSON.stringify(lvl.curvedTiles || [])),
      gimmicks: JSON.parse(JSON.stringify(lvl.gimmicks || [])),
      p1Spawn: { ...lvl.p1Spawn },
      p2Spawn: { ...lvl.p2Spawn },
    };
  }, []);

  const syncHistoryMeta = useCallback(() => {
    const h = historyRef.current;
    setHistoryMeta({
      canUndo: h.index > 0,
      canRedo: h.index < h.stack.length - 1,
    });
  }, []);

  const pushSnapshot = useCallback(
    (lvl: LevelData) => {
      const h = historyRef.current;
      if (h.levelId !== lvl.id) {
        h.stack = [makeSnapshot(lvl)];
        h.index = 0;
        h.levelId = lvl.id;
        syncHistoryMeta();
        return;
      }
      const nextStack = h.stack.slice(0, h.index + 1);
      nextStack.push(makeSnapshot(lvl));
      if (nextStack.length > 40) nextStack.shift();
      h.stack = nextStack;
      h.index = nextStack.length - 1;
      syncHistoryMeta();
    },
    [makeSnapshot, syncHistoryMeta]
  );

  // Reset history & camera when switching levels
  useEffect(() => {
    historyRef.current = {
      stack: [makeSnapshot(activeLevel)],
      index: 0,
      levelId: activeLevel.id,
    };
    syncHistoryMeta();
    setSelectedIds([]);
    setCamX(Math.max(240, (activeLevel.p1Spawn?.x || 4) * TILE_SIZE + 160));
    setCamY(Math.max(180, (activeLevel.p1Spawn?.y || 20) * TILE_SIZE - 40));
  }, [activeLevel.id]);

  const commitLevelUpdate = useCallback(
    (updated: LevelData, recordUndo: boolean = true) => {
      draftLevelRef.current = updated;
      if (recordUndo) {
        pushSnapshot(updated);
      }
      onUpdateLevel(updated);
    },
    [onUpdateLevel, pushSnapshot]
  );

  const filterSelectionToSnapshot = useCallback((snap: HistorySnapshot, prevIds: string[]) => {
    const curveIds = new Set(snap.curvedTiles.map((c) => c.id));
    const gimmickIds = new Set(snap.gimmicks.map((g) => g.id));
    return prevIds.filter((id) => {
      const parsed = parseTileSelectionId(id);
      if (parsed) {
        const val =
          parsed.layer === 'fg'
            ? snap.grid[parsed.row]?.[parsed.col]
            : snap.bgGrid?.[parsed.row]?.[parsed.col];
        return val !== undefined && val !== TileType.EMPTY;
      }
      return curveIds.has(id) || gimmickIds.has(id);
    });
  }, []);

  const handleUndo = useCallback(() => {
    const h = historyRef.current;
    if (h.index <= 0) return;
    h.index--;
    const snap = h.stack[h.index];
    if (snap) {
      const restored: LevelData = {
        ...activeLevel,
        grid: snap.grid.map((r) => [...r]),
        bgGrid: snap.bgGrid ? snap.bgGrid.map((r) => [...r]) : undefined,
        curvedTiles: JSON.parse(JSON.stringify(snap.curvedTiles)),
        gimmicks: JSON.parse(JSON.stringify(snap.gimmicks)),
        p1Spawn: { ...snap.p1Spawn },
        p2Spawn: { ...snap.p2Spawn },
      };
      draftLevelRef.current = restored;
      onUpdateLevel(restored);
      setSelectedIds((prev) => filterSelectionToSnapshot(snap, prev));
    }
    syncHistoryMeta();
  }, [activeLevel, filterSelectionToSnapshot, onUpdateLevel, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const h = historyRef.current;
    if (h.index >= h.stack.length - 1) return;
    h.index++;
    const snap = h.stack[h.index];
    if (snap) {
      const restored: LevelData = {
        ...activeLevel,
        grid: snap.grid.map((r) => [...r]),
        bgGrid: snap.bgGrid ? snap.bgGrid.map((r) => [...r]) : undefined,
        curvedTiles: JSON.parse(JSON.stringify(snap.curvedTiles)),
        gimmicks: JSON.parse(JSON.stringify(snap.gimmicks)),
        p1Spawn: { ...snap.p1Spawn },
        p2Spawn: { ...snap.p2Spawn },
      };
      draftLevelRef.current = restored;
      onUpdateLevel(restored);
      setSelectedIds((prev) => filterSelectionToSnapshot(snap, prev));
    }
    syncHistoryMeta();
  }, [activeLevel, filterSelectionToSnapshot, onUpdateLevel, syncHistoryMeta]);

  const [isDraggingPaint, setIsDraggingPaint] = useState<boolean>(false);
  const isDraggingPaintRef = useRef<boolean>(false);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const resizeHandleRef = useRef<
    | {
        active: true;
        kind: 'gimmick_corner';
        id: string;
        cornerX: -1 | 1;
        cornerY: -1 | 1;
        origX: number;
        origY: number;
        origW: number;
        origH: number;
        moved: boolean;
      }
    | {
        active: true;
        kind: 'curve_radius';
        id: string;
        centerX: number;
        centerY: number;
        origRadius: number;
        origRadiusY: number;
        moved: boolean;
      }
    | { active: false }
  >({ active: false });
  const [panOrigin, setPanOrigin] = useState<{ x: number; y: number; cx: number; cy: number }>({
    x: 0,
    y: 0,
    cx: 0,
    cy: 0,
  });
  const dragObjectsRef = useRef<{
    active: boolean;
    startWorldX: number;
    startWorldY: number;
    origPositions: Map<string, { x: number; y: number }>;
    origTiles: ClipboardTileEntry[];
    baseFgGrid: number[][] | null;
    baseBgGrid: number[][] | null;
    origNonTileIds: string[];
    origP1Spawn: { x: number; y: number };
    origP2Spawn: { x: number; y: number };
    moved: boolean;
  }>({
    active: false,
    startWorldX: 0,
    startWorldY: 0,
    origPositions: new Map(),
    origTiles: [],
    baseFgGrid: null,
    baseBgGrid: null,
    origNonTileIds: [],
    origP1Spawn: { x: 4, y: 20 },
    origP2Spawn: { x: 2, y: 20 },
    moved: false,
  });

  const [rectStart, setRectStart] = useState<{ col: number; row: number } | null>(null);
  const [hoverCell, setHoverCell] = useState<{ col: number; row: number } | null>(null);
  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);
  const lastSwipedCellRef = useRef<{ col: number; row: number } | null>(null);

  const [draftWidth, setDraftWidth] = useState<string>(String(activeLevel.width));
  const [draftHeight, setDraftHeight] = useState<string>(String(activeLevel.height));
  const [showBgStudioModal, setShowBgStudioModal] = useState<boolean>(false);

  useEffect(() => {
    setDraftWidth(String(activeLevel.width));
    setDraftHeight(String(activeLevel.height));
  }, [activeLevel.id, activeLevel.width, activeLevel.height]);

  const snapCoord = useCallback(
    (v: number) => {
      if (snapSize <= 0) return Math.round(v);
      return Math.round(v / snapSize) * snapSize;
    },
    [snapSize]
  );

  // Selected object manipulation helpers (works on Curved Tiles, Gimmicks, Loops, Rings, & Grid Tiles)
  const deleteSelectedObjects = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    const nextCurves = (activeLevel.curvedTiles || []).filter((c) => !idSet.has(c.id));
    const nextGimmicks = (activeLevel.gimmicks || []).filter((g) => !idSet.has(g.id));

    let gridChanged = false;
    let bgGridChanged = false;
    let nextGrid = activeLevel.grid;
    let nextBgGrid = activeLevel.bgGrid;

    for (const id of selectedIds) {
      const parsed = parseTileSelectionId(id);
      if (!parsed) continue;
      if (parsed.layer === 'fg') {
        if (!gridChanged) {
          nextGrid = activeLevel.grid.map((r) => [...r]);
          gridChanged = true;
        }
        if (nextGrid[parsed.row] && parsed.col >= 0 && parsed.col < activeLevel.width) {
          nextGrid[parsed.row][parsed.col] = TileType.EMPTY;
        }
      } else if (parsed.layer === 'bg' && activeLevel.bgGrid) {
        if (!bgGridChanged) {
          nextBgGrid = activeLevel.bgGrid.map((r) => [...r]);
          bgGridChanged = true;
        }
        if (nextBgGrid && nextBgGrid[parsed.row] && parsed.col >= 0 && parsed.col < activeLevel.width) {
          nextBgGrid[parsed.row][parsed.col] = TileType.EMPTY;
        }
      }
    }

    commitLevelUpdate({
      ...activeLevel,
      grid: nextGrid,
      bgGrid: nextBgGrid,
      curvedTiles: nextCurves,
      gimmicks: nextGimmicks,
    });
    setSelectedIds([]);
  }, [activeLevel, commitLevelUpdate, selectedIds]);

  const duplicateSelectedObjects = useCallback(
    (offsetX = 32, offsetY = 0) => {
      if (selectedIds.length === 0) return;
      const idSet = new Set(selectedIds);
      const newIds: string[] = [];
      const extraCurves: CurvedTerrainPiece[] = (activeLevel.curvedTiles || [])
        .filter((c) => idSet.has(c.id))
        .map((c) => {
          const id = `curve_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          newIds.push(id);
          return { ...JSON.parse(JSON.stringify(c)), id, x: c.x + offsetX, y: c.y + offsetY };
        });
      const extraGimmicks: GimmickObject[] = (activeLevel.gimmicks || [])
        .filter((g) => idSet.has(g.id))
        .map((g) => {
          const id = `gim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          newIds.push(id);
          return { ...JSON.parse(JSON.stringify(g)), id, x: g.x + offsetX, y: g.y + offsetY };
        });

      const dCol = Math.round(offsetX / TILE_SIZE) || (offsetY === 0 ? 1 : 0);
      const dRow = Math.round(offsetY / TILE_SIZE);
      let nextGrid = activeLevel.grid;
      let nextBgGrid = activeLevel.bgGrid;
      let gridCloned = false;
      let bgCloned = false;

      for (const id of selectedIds) {
        const parsed = parseTileSelectionId(id);
        if (!parsed) continue;
        const nc = parsed.col + dCol;
        const nr = parsed.row + dRow;
        if (nc < 0 || nc >= activeLevel.width || nr < 0 || nr >= activeLevel.height) continue;

        if (parsed.layer === 'fg') {
          const t = activeLevel.grid[parsed.row]?.[parsed.col];
          if (
            t !== undefined &&
            t !== TileType.EMPTY &&
            t !== TileType.SPAWN_P1 &&
            t !== TileType.SPAWN_P2
          ) {
            if (!gridCloned) {
              nextGrid = activeLevel.grid.map((r) => [...r]);
              gridCloned = true;
            }
            nextGrid[nr][nc] = t;
            newIds.push(makeTileSelectionId('fg', nc, nr));
          }
        } else if (activeLevel.bgGrid) {
          const t = activeLevel.bgGrid[parsed.row]?.[parsed.col];
          if (t !== undefined && t !== TileType.EMPTY) {
            if (!bgCloned) {
              nextBgGrid = activeLevel.bgGrid.map((r) => [...r]);
              bgCloned = true;
            }
            if (nextBgGrid) {
              nextBgGrid[nr][nc] = t;
              newIds.push(makeTileSelectionId('bg', nc, nr));
            }
          }
        }
      }

      if (newIds.length === 0) return;
      commitLevelUpdate({
        ...activeLevel,
        grid: nextGrid,
        bgGrid: nextBgGrid,
        curvedTiles: [...(activeLevel.curvedTiles || []), ...extraCurves],
        gimmicks: [...(activeLevel.gimmicks || []), ...extraGimmicks],
      });
      setSelectedIds(newIds);
    },
    [activeLevel, commitLevelUpdate, selectedIds]
  );

  const nudgeSelectedObjects = useCallback(
    (dCol: number, dRow: number) => {
      if (selectedIds.length === 0) return;
      const dxPx = dCol * TILE_SIZE;
      const dyPx = dRow * TILE_SIZE;
      const idSet = new Set(selectedIds);
      const nextCurves = (activeLevel.curvedTiles || []).map((c) =>
        idSet.has(c.id) ? { ...c, x: c.x + dxPx, y: c.y + dyPx } : c
      );
      const nextGimmicks = (activeLevel.gimmicks || []).map((g) =>
        idSet.has(g.id) ? { ...g, x: g.x + dxPx, y: g.y + dyPx } : g
      );

      const tileEntries: ClipboardTileEntry[] = [];
      const newIds: string[] = selectedIds.filter((id) => !id.startsWith('tile:'));
      let nextGrid = activeLevel.grid;
      let nextBgGrid = activeLevel.bgGrid;
      let nextP1 = activeLevel.p1Spawn ? { ...activeLevel.p1Spawn } : { x: 4, y: 20 };
      let nextP2 = activeLevel.p2Spawn ? { ...activeLevel.p2Spawn } : { x: 2, y: 20 };

      for (const id of selectedIds) {
        const parsed = parseTileSelectionId(id);
        if (!parsed) continue;
        const src =
          parsed.layer === 'fg'
            ? activeLevel.grid[parsed.row]?.[parsed.col]
            : activeLevel.bgGrid?.[parsed.row]?.[parsed.col];
        if (src !== undefined && src !== TileType.EMPTY) {
          tileEntries.push({ layer: parsed.layer, col: parsed.col, row: parsed.row, tile: src });
        }
      }

      if (tileEntries.length > 0) {
        const { effDCol, effDRow } = computeBoundedTileDelta(
          tileEntries,
          dCol,
          dRow,
          activeLevel.width,
          activeLevel.height
        );
        if (tileEntries.some((t) => t.layer === 'fg')) {
          nextGrid = activeLevel.grid.map((r) => [...r]);
          for (const ot of tileEntries) {
            if (ot.layer === 'fg' && nextGrid[ot.row]) nextGrid[ot.row][ot.col] = TileType.EMPTY;
          }
        }
        if (tileEntries.some((t) => t.layer === 'bg') && activeLevel.bgGrid) {
          nextBgGrid = activeLevel.bgGrid.map((r) => [...r]);
          for (const ot of tileEntries) {
            if (ot.layer === 'bg' && nextBgGrid && nextBgGrid[ot.row]) {
              nextBgGrid[ot.row][ot.col] = TileType.EMPTY;
            }
          }
        }
        for (const ot of tileEntries) {
          const nc = ot.col + effDCol;
          const nr = ot.row + effDRow;
          if (ot.layer === 'fg') {
            nextGrid[nr][nc] = ot.tile;
            if (ot.tile === TileType.SPAWN_P1) nextP1 = { x: nc, y: nr };
            if (ot.tile === TileType.SPAWN_P2) nextP2 = { x: nc, y: nr };
          } else if (nextBgGrid) {
            nextBgGrid[nr][nc] = ot.tile;
          }
          newIds.push(makeTileSelectionId(ot.layer, nc, nr));
        }
      }

      commitLevelUpdate({
        ...activeLevel,
        grid: nextGrid,
        bgGrid: nextBgGrid,
        curvedTiles: nextCurves,
        gimmicks: nextGimmicks,
        p1Spawn: nextP1,
        p2Spawn: nextP2,
      });
      setSelectedIds(newIds);
    },
    [activeLevel, commitLevelUpdate, selectedIds]
  );

  const copySelectedToClipboard = useCallback(() => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    const copiedTiles: ClipboardTileEntry[] = [];
    for (const id of selectedIds) {
      const parsed = parseTileSelectionId(id);
      if (!parsed) continue;
      const t =
        parsed.layer === 'fg'
          ? activeLevel.grid[parsed.row]?.[parsed.col]
          : activeLevel.bgGrid?.[parsed.row]?.[parsed.col];
      if (t !== undefined && t !== TileType.EMPTY) {
        copiedTiles.push({ layer: parsed.layer, col: parsed.col, row: parsed.row, tile: t });
      }
    }
    setClipboardObjects({
      curves: JSON.parse(
        JSON.stringify((activeLevel.curvedTiles || []).filter((c) => idSet.has(c.id)))
      ),
      gimmicks: JSON.parse(
        JSON.stringify((activeLevel.gimmicks || []).filter((g) => idSet.has(g.id)))
      ),
      tiles: copiedTiles,
    });
  }, [activeLevel, selectedIds]);

  const pasteFromClipboard = useCallback(() => {
    if (!clipboardObjects) return;
    const newIds: string[] = [];
    const pastedCurves: CurvedTerrainPiece[] = clipboardObjects.curves.map((c) => {
      const id = `curve_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      newIds.push(id);
      return { ...JSON.parse(JSON.stringify(c)), id, x: c.x + 48, y: c.y + 16 };
    });
    const pastedGimmicks: GimmickObject[] = clipboardObjects.gimmicks.map((g) => {
      const id = `gim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      newIds.push(id);
      return { ...JSON.parse(JSON.stringify(g)), id, x: g.x + 48, y: g.y + 16 };
    });

    let nextGrid = activeLevel.grid;
    let nextBgGrid = activeLevel.bgGrid;
    let gridCloned = false;
    let bgCloned = false;

    for (const ct of clipboardObjects.tiles || []) {
      if (ct.tile === TileType.SPAWN_P1 || ct.tile === TileType.SPAWN_P2) continue;
      const nc = ct.col + 1;
      const nr = ct.row;
      if (nc < 0 || nc >= activeLevel.width || nr < 0 || nr >= activeLevel.height) continue;
      if (ct.layer === 'fg') {
        if (!gridCloned) {
          nextGrid = activeLevel.grid.map((r) => [...r]);
          gridCloned = true;
        }
        nextGrid[nr][nc] = ct.tile;
        newIds.push(makeTileSelectionId('fg', nc, nr));
      } else if (activeLevel.bgGrid) {
        if (!bgCloned) {
          nextBgGrid = activeLevel.bgGrid.map((r) => [...r]);
          bgCloned = true;
        }
        if (nextBgGrid) {
          nextBgGrid[nr][nc] = ct.tile;
          newIds.push(makeTileSelectionId('bg', nc, nr));
        }
      }
    }

    if (newIds.length === 0) return;
    commitLevelUpdate({
      ...activeLevel,
      grid: nextGrid,
      bgGrid: nextBgGrid,
      curvedTiles: [...(activeLevel.curvedTiles || []), ...pastedCurves],
      gimmicks: [...(activeLevel.gimmicks || []), ...pastedGimmicks],
    });
    setSelectedIds(newIds);
    setToolMode('select');
  }, [activeLevel, clipboardObjects, commitLevelUpdate]);

  // Stable reference to current editor state for the render loop
  const stateRef = useRef({
    activeLevel,
    activeTileset,
    camX,
    camY,
    cameraZoom,
    editorLayer,
    showGrid,
    hoverCell,
    hoverWorld,
    toolMode,
    slopeStyle,
    selectedTile,
    selectedCurvePresetKey,
    rectStart,
    selectedIds,
    marqueeBox,
  });

  useEffect(() => {
    stateRef.current = {
      activeLevel,
      activeTileset,
      camX,
      camY,
      cameraZoom,
      editorLayer,
      showGrid,
      hoverCell,
      hoverWorld,
      toolMode,
      slopeStyle,
      selectedTile,
      selectedCurvePresetKey,
      rectStart,
      selectedIds,
      marqueeBox,
    };
  });

  // Render Loop for Editor Viewport (60fps)
  useEffect(() => {
    let animId = 0;
    let tick = 0;

    const renderLoop = () => {
      tick++;
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const s = stateRef.current;
          const effW = Math.round(canvas.width / s.cameraZoom);
          const effH = Math.round(canvas.height / s.cameraZoom);

          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.save();
          ctx.scale(s.cameraZoom, s.cameraZoom);
          renderViewport(
            ctx,
            effW,
            effH,
            s.camX,
            s.camY,
            s.activeLevel,
            s.activeLevel.grid,
            s.activeTileset,
            [],
            [],
            [],
            [],
            [],
            [],
            tick,
            s.showGrid,
            [],
            true,
            undefined,
            new Set(s.selectedIds)
          );

          const camLeft = Math.floor(s.camX - effW / 2);
          const camTop = Math.floor(s.camY - effH / 2);

          // Selected Grid Tile Highlights (Loops, Rings, Blocks, Spawns, Badniks)
          for (const selId of s.selectedIds) {
            const parsed = parseTileSelectionId(selId);
            if (!parsed) continue;
            const tVal =
              parsed.layer === 'fg'
                ? s.activeLevel.grid[parsed.row]?.[parsed.col]
                : s.activeLevel.bgGrid?.[parsed.row]?.[parsed.col];
            const txPx = parsed.col * TILE_SIZE - camLeft;
            const tyPx = parsed.row * TILE_SIZE - camTop;
            const span = tVal === TileType.LOOP_HEAD ? TILE_SIZE * 6 : TILE_SIZE;
            ctx.save();
            ctx.fillStyle =
              parsed.layer === 'bg' ? 'rgba(192, 132, 252, 0.22)' : 'rgba(34, 211, 238, 0.22)';
            ctx.strokeStyle = parsed.layer === 'bg' ? '#C084FC' : '#22D3EE';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 3]);
            ctx.fillRect(txPx, tyPx, span, span);
            ctx.strokeRect(txPx, tyPx, span, span);
            ctx.restore();
          }

          // Interactive Resize Handles on Single Selected Water/Gravity Zone or Curved Tile
          if (s.toolMode === 'select' && s.selectedIds.length === 1) {
            const selId = s.selectedIds[0];
            const selGim = (s.activeLevel.gimmicks || []).find((g) => g.id === selId);
            if (selGim && (selGim.type === 'water_zone' || selGim.type === 'gravity_flip')) {
              const hx = selGim.width / 2;
              const hy = selGim.height / 2;
              const corners: Array<[number, number]> = [
                [selGim.x - hx - camLeft, selGim.y - hy - camTop],
                [selGim.x + hx - camLeft, selGim.y - hy - camTop],
                [selGim.x - hx - camLeft, selGim.y + hy - camTop],
                [selGim.x + hx - camLeft, selGim.y + hy - camTop],
              ];
              ctx.save();
              for (const [cx, cy] of corners) {
                ctx.fillStyle = '#FFFFFF';
                ctx.strokeStyle = '#0284C7';
                ctx.lineWidth = 2;
                ctx.fillRect(cx - 5, cy - 5, 10, 10);
                ctx.strokeRect(cx - 5, cy - 5, 10, 10);
              }
              ctx.restore();
            }
            const selCurvePiece = (s.activeLevel.curvedTiles || []).find((c) => c.id === selId);
            if (selCurvePiece) {
              const rotRad = ((selCurvePiece.rotationDeg || 0) * Math.PI) / 180;
              const handleX = selCurvePiece.x + Math.cos(rotRad) * selCurvePiece.radius - camLeft;
              const handleY = selCurvePiece.y + Math.sin(rotRad) * selCurvePiece.radius - camTop;
              ctx.save();
              ctx.strokeStyle = 'rgba(34, 211, 238, 0.7)';
              ctx.lineWidth = 1.5;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(selCurvePiece.x - camLeft, selCurvePiece.y - camTop);
              ctx.lineTo(handleX, handleY);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.fillStyle = '#22D3EE';
              ctx.strokeStyle = '#090D16';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(handleX, handleY, 6, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
          }

          // Marquee Box Overlay
          if (s.marqueeBox) {
            const left = Math.min(s.marqueeBox.startX, s.marqueeBox.endX) - camLeft;
            const top = Math.min(s.marqueeBox.startY, s.marqueeBox.endY) - camTop;
            const width = Math.abs(s.marqueeBox.endX - s.marqueeBox.startX);
            const height = Math.abs(s.marqueeBox.endY - s.marqueeBox.startY);
            ctx.save();
            ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.fillRect(left, top, width, height);
            ctx.strokeRect(left, top, width, height);
            ctx.restore();
          }

          // Placement / Cursor Preview Highlight
          if (s.toolMode === 'place_curve' && s.hoverWorld) {
            const tpl =
              CURVE_PRESETS.find((p) => p.key === s.selectedCurvePresetKey) || CURVE_PRESETS[0];
            const d = tpl.defaults;
            const cx = s.hoverWorld.x - camLeft;
            const cy = s.hoverWorld.y - camTop;
            const rx = Math.max(12, d.radius);
            const ry = Math.max(12, d.radiusY ?? d.radius);
            const rotRad = ((d.rotationDeg || 0) * Math.PI) / 180;
            const startRad = ((d.startDeg ?? 0) * Math.PI) / 180;
            const endRad = ((d.endDeg ?? 360) * Math.PI) / 180;
            const fullCircle = Math.abs((d.endDeg ?? 360) - (d.startDeg ?? 0)) >= 359;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(rotRad);
            ctx.beginPath();
            if (d.thickness > 0) {
              const irx = Math.max(8, rx - d.thickness);
              const iry = Math.max(8, ry - d.thickness);
              if (fullCircle) {
                ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
                ctx.ellipse(0, 0, irx, iry, 0, Math.PI * 2, 0, true);
              } else {
                ctx.ellipse(0, 0, rx, ry, 0, startRad, endRad);
                ctx.ellipse(0, 0, irx, iry, 0, endRad, startRad, true);
                ctx.closePath();
              }
            } else if (fullCircle) {
              ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
            } else {
              ctx.moveTo(0, 0);
              ctx.ellipse(0, 0, rx, ry, 0, startRad, endRad);
              ctx.closePath();
            }
            ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
            ctx.fill('evenodd');
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.stroke();

            ctx.setLineDash([]);
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(0, 0, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (s.toolMode === 'place_gimmick' && s.hoverWorld) {
            ctx.save();
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(s.hoverWorld.x - camLeft - 32, s.hoverWorld.y - camTop - 24, 64, 48);
            ctx.restore();
          } else if (
            (s.toolMode === 'stamp_hill_up' || s.toolMode === 'stamp_hill_down') &&
            s.hoverCell
          ) {
            const dir = s.toolMode === 'stamp_hill_up' ? 'up' : 'down';
            const anchorC = s.rectStart?.col ?? s.hoverCell.col;
            const anchorR = s.rectStart?.row ?? s.hoverCell.row;
            const previewCells = computeSmartSlopeCells(
              anchorC,
              anchorR,
              s.hoverCell.col,
              s.hoverCell.row,
              dir,
              s.activeLevel.grid,
              s.activeLevel.height,
              s.activeLevel.width,
              s.slopeStyle
            );
            ctx.save();
            for (const item of previewCells) {
              const px = item.col * TILE_SIZE - camLeft;
              const py = item.row * TILE_SIZE - camTop;
              if (item.isFill) {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              } else {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.42)';
                ctx.strokeStyle = '#34D399';
                ctx.lineWidth = 2;
                ctx.beginPath();
                if (item.tile === TileType.SLOPE_UP_LOW) {
                  ctx.moveTo(px, py + TILE_SIZE);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE * 0.5);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE);
                } else if (item.tile === TileType.SLOPE_UP_HIGH) {
                  ctx.moveTo(px, py + TILE_SIZE * 0.5);
                  ctx.lineTo(px + TILE_SIZE, py);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE);
                  ctx.lineTo(px, py + TILE_SIZE);
                } else if (item.tile === TileType.SLOPE_DOWN_HIGH) {
                  ctx.moveTo(px, py);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE * 0.5);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE);
                  ctx.lineTo(px, py + TILE_SIZE);
                } else if (item.tile === TileType.SLOPE_DOWN_LOW) {
                  ctx.moveTo(px, py + TILE_SIZE * 0.5);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE);
                  ctx.lineTo(px, py + TILE_SIZE);
                } else if (item.tile === TileType.SLOPE_45_UP) {
                  ctx.moveTo(px, py + TILE_SIZE);
                  ctx.lineTo(px + TILE_SIZE, py);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE);
                } else if (item.tile === TileType.SLOPE_45_DOWN) {
                  ctx.moveTo(px, py);
                  ctx.lineTo(px + TILE_SIZE, py + TILE_SIZE);
                  ctx.lineTo(px, py + TILE_SIZE);
                }
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              }
            }
            ctx.restore();
          } else if (s.toolMode === 'smart_water' && s.hoverCell) {
            const c1 = s.rectStart?.col ?? s.hoverCell.col;
            const r1 = s.rectStart?.row ?? s.hoverCell.row;
            const c2 = s.hoverCell.col;
            const r2 = s.hoverCell.row;
            const minC = Math.min(c1, c2);
            const maxC = Math.max(c1, c2);
            const minR = Math.min(r1, r2);
            const maxR = Math.max(r1, r2);
            const wxPx = minC * TILE_SIZE - camLeft;
            const wyPx = minR * TILE_SIZE - camTop;
            const wPx = (maxC - minC + 1) * TILE_SIZE;
            const hPx = (maxR - minR + 1) * TILE_SIZE;

            ctx.save();
            ctx.fillStyle = 'rgba(14, 165, 233, 0.34)';
            ctx.fillRect(wxPx, wyPx, wPx, hPx);

            // Surface ripple preview along top edge
            ctx.strokeStyle = '#67E8F9';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            for (let x = 0; x <= wPx; x += 8) {
              const waveY = wyPx + Math.sin(x * 0.12 + tick * 0.14) * 2.5;
              if (x === 0) ctx.moveTo(wxPx + x, waveY);
              else ctx.lineTo(wxPx + x, waveY);
            }
            ctx.stroke();

            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 3]);
            ctx.strokeRect(wxPx, wyPx, wPx, hPx);
            ctx.setLineDash([]);

            ctx.font = 'bold 10px monospace';
            ctx.fillStyle = '#E0F2FE';
            ctx.fillText(
              `${maxC - minC + 1}×${maxR - minR + 1} tiles (${wPx}×${hPx}px)`,
              wxPx + 6,
              wyPx + 15
            );
            ctx.restore();
          } else if (s.hoverCell && s.toolMode !== 'select' && s.toolMode !== 'pan_camera') {
            const sx = s.hoverCell.col * TILE_SIZE - camLeft;
            const sy = s.hoverCell.row * TILE_SIZE - camTop;

            ctx.save();
            ctx.strokeStyle =
              s.toolMode === 'erase'
                ? '#F43F5E'
                : s.editorLayer === 'background'
                ? '#A855F7'
                : '#38BDF8';
            ctx.lineWidth = 2;
            if (s.toolMode === 'ground_rect' && s.rectStart) {
              const minC = Math.min(s.rectStart.col, s.hoverCell.col);
              const maxC = Math.max(s.rectStart.col, s.hoverCell.col);
              const minR = Math.min(s.rectStart.row, s.hoverCell.row);
              const maxR = Math.max(s.rectStart.row, s.hoverCell.row);
              ctx.strokeRect(
                minC * TILE_SIZE - camLeft,
                minR * TILE_SIZE - camTop,
                (maxC - minC + 1) * TILE_SIZE,
                (maxR - minR + 1) * TILE_SIZE
              );
            } else if (s.selectedTile === TileType.LOOP_HEAD && s.toolMode === 'brush') {
              ctx.strokeRect(sx, sy, TILE_SIZE * 6, TILE_SIZE * 6);
            } else {
              ctx.strokeRect(sx, sy, TILE_SIZE, TILE_SIZE);
            }
            ctx.restore();
          }
          ctx.restore();
        }
      }
      animId = requestAnimationFrame(renderLoop);
    };

    animId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Keyboard shortcuts: WASD/Arrows pan + Undo/Redo + Copy/Paste/Duplicate/Delete
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'SELECT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectedToClipboard();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteFromClipboard();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelectedObjects(32, 0);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          deleteSelectedObjects();
          return;
        }
      }

      if (e.key === 'Escape') {
        if (selectedIds.length > 0 || rectStart) {
          e.preventDefault();
          setSelectedIds([]);
          setRectStart(null);
          setMarqueeBox(null);
        }
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const lk = e.key.toLowerCase();
        if (lk === 'v') {
          setToolMode('select');
          return;
        }
        if (lk === 'b') {
          setToolMode('brush');
          return;
        }
        if (lk === 'e') {
          setToolMode('erase');
          return;
        }
        if (lk === 'f') {
          setToolMode('fill');
          return;
        }
        if (lk === 'i') {
          setToolMode('eyedropper');
          return;
        }
        if (lk === 'h') {
          setToolMode('pan_camera');
          return;
        }
        if (lk === 'g') {
          setShowGrid((g) => !g);
          return;
        }
        if (lk === 'm') {
          setSnapSize((s) => (s === 32 ? 16 : s === 16 ? 0 : 32));
          return;
        }
      }

      const step = fastPan ? 160 : 64;
      const maxW = activeLevel.width * TILE_SIZE;
      const maxH = activeLevel.height * TILE_SIZE;
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        setCamX((x) => Math.min(maxW - 200, x + step));
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        setCamX((x) => Math.max(200, x - step));
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        setCamY((y) => Math.max(160, y - step));
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        setCamY((y) => Math.min(maxH - 160, y + step));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeLevel.width,
    activeLevel.height,
    fastPan,
    handleUndo,
    handleRedo,
    copySelectedToClipboard,
    pasteFromClipboard,
    duplicateSelectedObjects,
    deleteSelectedObjects,
    selectedIds.length,
    rectStart,
  ]);

  const getWorldCoordsFromClientPos = (
    clientX: number,
    clientY: number
  ): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const effW = Math.round(canvas.width / cameraZoom);
    const effH = Math.round(canvas.height / cameraZoom);
    const scaleX = effW / rect.width;
    const scaleY = effH / rect.height;
    const canvasX = (clientX - rect.left) * scaleX;
    const canvasY = (clientY - rect.top) * scaleY;

    const worldX = canvasX + Math.floor(camX - effW / 2);
    const worldY = canvasY + Math.floor(camY - effH / 2);
    return { x: worldX, y: worldY };
  };

  const getGridCoordsFromClientPos = (
    clientX: number,
    clientY: number
  ): { col: number; row: number } | null => {
    const w = getWorldCoordsFromClientPos(clientX, clientY);
    if (!w) return null;
    const col = Math.floor(w.x / TILE_SIZE);
    const row = Math.floor(w.y / TILE_SIZE);
    if (col < 0 || col >= activeLevel.width || row < 0 || row >= activeLevel.height) {
      return null;
    }
    return { col, row };
  };

  const hitTestObjectAt = (wx: number, wy: number): string | null => {
    const gimmicks = activeLevel.gimmicks || [];
    // 1. Check compact/interactive gimmicks first (above zones)
    for (let i = gimmicks.length - 1; i >= 0; i--) {
      const g = gimmicks[i];
      if (g.type === 'water_zone' || g.type === 'gravity_flip') continue;
      const hw = Math.max(24, g.width * 0.5);
      const hh = Math.max(24, g.height * 0.5);
      if (Math.abs(wx - g.x) <= hw && Math.abs(wy - g.y) <= hh) {
        return g.id;
      }
      if (g.type === 'pulley_handle') {
        const len = g.length || 200;
        const rad = ((g.rotationDeg || 0) * Math.PI) / 180;
        const ex = g.x + Math.cos(rad) * len;
        const ey = g.y + Math.sin(rad) * len;
        if (Math.hypot(wx - ex, wy - ey) <= 28) return g.id;
      }
    }

    // 2. Check curved terrain pieces
    const curves = activeLevel.curvedTiles || [];
    for (let i = curves.length - 1; i >= 0; i--) {
      const c = curves[i];
      const rx = Math.max(24, c.radius);
      const ry = Math.max(24, c.radiusY ?? c.radius);
      if (Math.abs(wx - c.x) <= rx && Math.abs(wy - c.y) <= ry) {
        return c.id;
      }
    }

    // 3. Check grid tiles (360° Loops, Rings, Ground, Monitors, Badniks, Spawns, etc.)
    const col = Math.floor(wx / TILE_SIZE);
    const row = Math.floor(wy / TILE_SIZE);
    if (col >= 0 && col < activeLevel.width && row >= 0 && row < activeLevel.height) {
      if (editorLayer === 'background' && activeLevel.bgGrid) {
        const bgTile = activeLevel.bgGrid[row]?.[col];
        if (bgTile !== undefined && bgTile !== TileType.EMPTY) {
          return makeTileSelectionId('bg', col, row);
        }
      }

      // Check 6x6 LOOP_HEAD footprint if user clicked anywhere on a loop
      for (let lr = Math.max(0, row - 5); lr <= row; lr++) {
        for (let lc = Math.max(0, col - 5); lc <= col; lc++) {
          if (activeLevel.grid[lr]?.[lc] === TileType.LOOP_HEAD) {
            return makeTileSelectionId('fg', lc, lr);
          }
        }
      }

      const fgTile = activeLevel.grid[row]?.[col];
      if (fgTile !== undefined && fgTile !== TileType.EMPTY) {
        return makeTileSelectionId('fg', col, row);
      }

      if (activeLevel.bgGrid) {
        const bgTile = activeLevel.bgGrid[row]?.[col];
        if (bgTile !== undefined && bgTile !== TileType.EMPTY) {
          return makeTileSelectionId('bg', col, row);
        }
      }
    }

    // 4. Finally check area zone gimmicks (Water Zones / Anti-Gravity Zones)
    for (let i = gimmicks.length - 1; i >= 0; i--) {
      const g = gimmicks[i];
      if (g.type !== 'water_zone' && g.type !== 'gravity_flip') continue;
      const hw = Math.max(24, g.width * 0.5);
      const hh = Math.max(24, g.height * 0.5);
      if (Math.abs(wx - g.x) <= hw && Math.abs(wy - g.y) <= hh) {
        return g.id;
      }
    }
    return null;
  };

  const hitTestResizeHandleAt = (wx: number, wy: number) => {
    if (selectedIds.length !== 1) return null;
    const selId = selectedIds[0];
    const tol = 13 / Math.max(0.4, cameraZoom);

    const selGim = (activeLevel.gimmicks || []).find((g) => g.id === selId);
    if (selGim && (selGim.type === 'water_zone' || selGim.type === 'gravity_flip')) {
      const hx = selGim.width / 2;
      const hy = selGim.height / 2;
      const corners: Array<{ cx: -1 | 1; cy: -1 | 1; x: number; y: number }> = [
        { cx: -1, cy: -1, x: selGim.x - hx, y: selGim.y - hy },
        { cx: 1, cy: -1, x: selGim.x + hx, y: selGim.y - hy },
        { cx: -1, cy: 1, x: selGim.x - hx, y: selGim.y + hy },
        { cx: 1, cy: 1, x: selGim.x + hx, y: selGim.y + hy },
      ];
      for (const c of corners) {
        if (Math.abs(wx - c.x) <= tol && Math.abs(wy - c.y) <= tol) {
          return {
            kind: 'gimmick_corner' as const,
            gimmick: selGim,
            cornerX: c.cx,
            cornerY: c.cy,
          };
        }
      }
    }

    const selCurvePiece = (activeLevel.curvedTiles || []).find((c) => c.id === selId);
    if (selCurvePiece) {
      const rotRad = ((selCurvePiece.rotationDeg || 0) * Math.PI) / 180;
      const rx = selCurvePiece.x + Math.cos(rotRad) * selCurvePiece.radius;
      const ry = selCurvePiece.y + Math.sin(rotRad) * selCurvePiece.radius;
      if (Math.hypot(wx - rx, wy - ry) <= tol) {
        return {
          kind: 'curve_radius' as const,
          curve: selCurvePiece,
        };
      }
    }
    return null;
  };

  const eyedropSampleAt = (wx: number, wy: number) => {
    const col = Math.floor(wx / TILE_SIZE);
    const row = Math.floor(wy / TILE_SIZE);
    if (col >= 0 && col < activeLevel.width && row >= 0 && row < activeLevel.height) {
      const fgTile = activeLevel.grid[row]?.[col];
      const bgTile = activeLevel.bgGrid?.[row]?.[col];
      if (editorLayer === 'background' && bgTile !== undefined && bgTile !== TileType.EMPTY) {
        setSelectedTile(bgTile);
        setToolMode('brush');
        return;
      }
      if (fgTile !== undefined && fgTile !== TileType.EMPTY) {
        setSelectedTile(fgTile);
        setEditorLayer('foreground');
        setToolMode('brush');
        return;
      }
      if (bgTile !== undefined && bgTile !== TileType.EMPTY) {
        setSelectedTile(bgTile);
        setEditorLayer('background');
        setToolMode('brush');
        return;
      }
    }

    const hitId = hitTestObjectAt(wx, wy);
    if (hitId) {
      const gim = (activeLevel.gimmicks || []).find((g) => g.id === hitId);
      if (gim) {
        setSelectedGimmickType(gim.type);
        setActiveCategory('classic_gimmicks');
        setToolMode('place_gimmick');
        return;
      }
      const crv = (activeLevel.curvedTiles || []).find((c) => c.id === hitId);
      if (crv) {
        const matchPreset = CURVE_PRESETS.find((p) => p.defaults.shape === crv.shape);
        if (matchPreset) setSelectedCurvePresetKey(matchPreset.key);
        setActiveCategory('curved');
        setToolMode('place_curve');
      }
    }
  };

  const floodFillAt = (startCol: number, startRow: number) => {
    const curLevel = draftLevelRef.current;
    const isBgEdit = editorLayer === 'background';
    if (
      !isBgEdit &&
      (selectedTile === TileType.SPAWN_P1 ||
        selectedTile === TileType.SPAWN_P2 ||
        selectedTile === TileType.LOOP_HEAD ||
        selectedTile === TileType.ONE_WAY_DOOR)
    ) {
      applyToolCells([{ col: startCol, row: startRow }], true);
      return;
    }

    const srcGrid = isBgEdit
      ? curLevel.bgGrid && curLevel.bgGrid.length === curLevel.height
        ? curLevel.bgGrid
        : Array.from({ length: curLevel.height }, () =>
            Array(curLevel.width).fill(TileType.EMPTY)
          )
      : curLevel.grid;

    const targetTile = srcGrid[startRow]?.[startCol] ?? TileType.EMPTY;
    if (targetTile === selectedTile) return;

    const nextGrid = srcGrid.map((r) => [...r]);
    const queue: Array<[number, number]> = [[startCol, startRow]];
    const visited = new Set<string>([`${startCol},${startRow}`]);
    let filled = 0;

    while (queue.length > 0 && filled < 2500) {
      const [c, r] = queue.shift()!;
      if (r < 0 || r >= curLevel.height || c < 0 || c >= curLevel.width) continue;
      if ((nextGrid[r]?.[c] ?? TileType.EMPTY) !== targetTile) continue;
      nextGrid[r][c] = selectedTile;
      filled++;
      const neighbors: Array<[number, number]> = [
        [c + 1, r],
        [c - 1, r],
        [c, r + 1],
        [c, r - 1],
      ];
      for (const [nc, nr] of neighbors) {
        if (nc >= 0 && nc < curLevel.width && nr >= 0 && nr < curLevel.height) {
          const key = `${nc},${nr}`;
          if (!visited.has(key)) {
            visited.add(key);
            queue.push([nc, nr]);
          }
        }
      }
    }

    if (filled > 0) {
      commitLevelUpdate(
        isBgEdit ? { ...curLevel, bgGrid: nextGrid } : { ...curLevel, grid: nextGrid },
        true
      );
    }
  };

  const placeCurveAt = (wx: number, wy: number) => {
    const tpl =
      CURVE_PRESETS.find((p) => p.key === selectedCurvePresetKey) || CURVE_PRESETS[0];
    const id = `curve_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const created: CurvedTerrainPiece = {
      ...JSON.parse(JSON.stringify(tpl.defaults)),
      id,
      x: snapCoord(wx),
      y: snapCoord(wy),
    };
    commitLevelUpdate({
      ...activeLevel,
      curvedTiles: [...(activeLevel.curvedTiles || []), created],
    });
    setSelectedIds([id]);
    setToolMode('select');
  };

  const placeGimmickAt = (wx: number, wy: number) => {
    const tpl =
      CLASSIC_GIMMICK_PRESETS.find((p) => p.type === selectedGimmickType) ||
      CLASSIC_GIMMICK_PRESETS[0];
    const id = `gim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const created: GimmickObject = {
      ...JSON.parse(JSON.stringify(tpl.defaults)),
      id,
      x: snapCoord(wx),
      y: snapCoord(wy),
    };
    commitLevelUpdate({
      ...activeLevel,
      gimmicks: [...(activeLevel.gimmicks || []), created],
    });
    setSelectedIds([id]);
    setToolMode('select');
  };

  const applyToolCells = (
    cells: Array<{ col: number; row: number }>,
    recordUndo: boolean = true
  ) => {
    const curLevel = draftLevelRef.current;
    const isBgEdit = editorLayer === 'background';
    const nextGrid = curLevel.grid.map((r) => [...r]);
    const nextBgGrid = (
      curLevel.bgGrid && curLevel.bgGrid.length === curLevel.height
        ? curLevel.bgGrid.map((r) => [...r])
        : Array.from({ length: curLevel.height }, () =>
            Array(curLevel.width).fill(TileType.EMPTY)
          )
    );
    let nextP1 = curLevel.p1Spawn ? { ...curLevel.p1Spawn } : { x: 4, y: 20 };
    let nextP2 = curLevel.p2Spawn ? { ...curLevel.p2Spawn } : { x: 2, y: 20 };

    const setCell = (c: number, r: number, t: TileType) => {
      if (r >= 0 && r < curLevel.height && c >= 0 && c < curLevel.width) {
        if (isBgEdit) {
          while (nextBgGrid.length <= r) {
            nextBgGrid.push(Array(curLevel.width).fill(TileType.EMPTY));
          }
          if (nextBgGrid[r]) nextBgGrid[r][c] = t;
        } else {
          while (nextGrid.length <= r) {
            nextGrid.push(Array(curLevel.width).fill(TileType.EMPTY));
          }
          if (nextGrid[r]) nextGrid[r][c] = t;
        }
      }
    };

    for (const { col, row } of cells) {
      if (toolMode === 'erase') {
        setCell(col, row, TileType.EMPTY);
      } else if (toolMode === 'brush' || toolMode === 'fill') {
        if (selectedTile === TileType.SPAWN_P1 && !isBgEdit) {
          for (let r = 0; r < curLevel.height; r++) {
            for (let c = 0; c < curLevel.width; c++) {
              if (nextGrid[r][c] === TileType.SPAWN_P1) nextGrid[r][c] = TileType.EMPTY;
            }
          }
          nextP1 = { x: col, y: row };
          setCell(col, row, selectedTile);
        } else if (selectedTile === TileType.SPAWN_P2 && !isBgEdit) {
          for (let r = 0; r < curLevel.height; r++) {
            for (let c = 0; c < curLevel.width; c++) {
              if (nextGrid[r][c] === TileType.SPAWN_P2) nextGrid[r][c] = TileType.EMPTY;
            }
          }
          nextP2 = { x: col, y: row };
          setCell(col, row, selectedTile);
        } else if (selectedTile === TileType.ONE_WAY_DOOR && !isBgEdit) {
          setCell(col, row, TileType.ONE_WAY_DOOR);
          setCell(col, row - 1, TileType.ONE_WAY_DOOR);
          setCell(col, row - 2, TileType.ONE_WAY_DOOR);
        } else {
          setCell(col, row, selectedTile);
        }
      } else if (toolMode === 'stamp_hill_up' || toolMode === 'stamp_hill_down') {
        const slopeCells = computeSmartSlopeCells(
          col,
          row,
          col,
          row,
          toolMode === 'stamp_hill_up' ? 'up' : 'down',
          curLevel.grid,
          curLevel.height,
          curLevel.width,
          slopeStyle
        );
        for (const item of slopeCells) {
          setCell(item.col, item.row, item.tile);
        }
      } else if (toolMode === 'stamp_ring_arc') {
        const offsets = [
          [0, 0],
          [1, -1],
          [2, -2],
          [3, -2],
          [4, -1],
          [5, 0],
        ];
        offsets.forEach(([dx, dy]) => setCell(col + dx, row + dy, TileType.RING));
      } else if (toolMode === 'stamp_loop_runway') {
        for (let x = col; x < col + 12; x++) {
          setCell(x, row, TileType.GROUND_TOP);
          for (let y = row + 1; y < Math.min(curLevel.height, row + 5); y++) {
            setCell(x, y, TileType.GROUND_DEEP);
          }
        }
        setCell(col + 1, row - 1, TileType.BOOSTER_RIGHT);
        setCell(col + 3, row - 6, TileType.LOOP_HEAD);
        setCell(col + 5, row - 3, TileType.RING);
        setCell(col + 6, row - 3, TileType.RING);
        setCell(col + 7, row - 3, TileType.RING);
      }
    }

    commitLevelUpdate(
      {
        ...curLevel,
        grid: nextGrid,
        bgGrid: nextBgGrid,
        p1Spawn: nextP1,
        p2Spawn: nextP2,
      },
      recordUndo
    );
  };

  const applyToolAt = (col: number, row: number, recordUndo: boolean = true) => {
    applyToolCells([{ col, row }], recordUndo);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || e.button === 2 || toolMode === 'pan_camera' || (e.shiftKey && toolMode !== 'select')) {
      setIsPanning(true);
      setPanOrigin({ x: e.clientX, y: e.clientY, cx: camX, cy: camY });
      return;
    }

    const world = getWorldCoordsFromClientPos(e.clientX, e.clientY);
    if (!world) return;

    if (toolMode === 'eyedropper' || (e.altKey && (toolMode === 'brush' || toolMode === 'erase' || toolMode === 'fill'))) {
      eyedropSampleAt(world.x, world.y);
      return;
    }

    if (toolMode === 'place_curve') {
      placeCurveAt(world.x, world.y);
      return;
    }
    if (toolMode === 'place_gimmick') {
      placeGimmickAt(world.x, world.y);
      return;
    }

    if (toolMode === 'select') {
      const resizeHit = !e.shiftKey ? hitTestResizeHandleAt(world.x, world.y) : null;
      if (resizeHit) {
        if (resizeHit.kind === 'gimmick_corner') {
          resizeHandleRef.current = {
            active: true,
            kind: 'gimmick_corner',
            id: resizeHit.gimmick.id,
            cornerX: resizeHit.cornerX,
            cornerY: resizeHit.cornerY,
            origX: resizeHit.gimmick.x,
            origY: resizeHit.gimmick.y,
            origW: resizeHit.gimmick.width,
            origH: resizeHit.gimmick.height,
            moved: false,
          };
        } else {
          resizeHandleRef.current = {
            active: true,
            kind: 'curve_radius',
            id: resizeHit.curve.id,
            centerX: resizeHit.curve.x,
            centerY: resizeHit.curve.y,
            origRadius: resizeHit.curve.radius,
            origRadiusY: resizeHit.curve.radiusY ?? resizeHit.curve.radius,
            moved: false,
          };
        }
        return;
      }

      const hitId = hitTestObjectAt(world.x, world.y);
      if (hitId) {
        let nextSel = [...selectedIds];
        if (e.shiftKey) {
          if (nextSel.includes(hitId)) {
            nextSel = nextSel.filter((id) => id !== hitId);
          } else {
            nextSel.push(hitId);
          }
        } else if (!nextSel.includes(hitId)) {
          nextSel = [hitId];
        }
        setSelectedIds(nextSel);

        const orig = new Map<string, { x: number; y: number }>();
        const selSet = new Set(nextSel);
        for (const c of activeLevel.curvedTiles || []) {
          if (selSet.has(c.id)) orig.set(c.id, { x: c.x, y: c.y });
        }
        for (const g of activeLevel.gimmicks || []) {
          if (selSet.has(g.id)) orig.set(g.id, { x: g.x, y: g.y });
        }

        const origTiles: ClipboardTileEntry[] = [];
        for (const id of nextSel) {
          const parsed = parseTileSelectionId(id);
          if (!parsed) continue;
          const tVal =
            parsed.layer === 'fg'
              ? activeLevel.grid[parsed.row]?.[parsed.col]
              : activeLevel.bgGrid?.[parsed.row]?.[parsed.col];
          if (tVal !== undefined && tVal !== TileType.EMPTY) {
            origTiles.push({ layer: parsed.layer, col: parsed.col, row: parsed.row, tile: tVal });
          }
        }

        let baseFgGrid: number[][] | null = null;
        if (origTiles.some((t) => t.layer === 'fg')) {
          baseFgGrid = activeLevel.grid.map((r) => [...r]);
          for (const ot of origTiles) {
            if (ot.layer === 'fg' && baseFgGrid[ot.row]) {
              baseFgGrid[ot.row][ot.col] = TileType.EMPTY;
            }
          }
        }
        let baseBgGrid: number[][] | null = null;
        if (origTiles.some((t) => t.layer === 'bg') && activeLevel.bgGrid) {
          baseBgGrid = activeLevel.bgGrid.map((r) => [...r]);
          for (const ot of origTiles) {
            if (ot.layer === 'bg' && baseBgGrid[ot.row]) {
              baseBgGrid[ot.row][ot.col] = TileType.EMPTY;
            }
          }
        }

        dragObjectsRef.current = {
          active: true,
          startWorldX: world.x,
          startWorldY: world.y,
          origPositions: orig,
          origTiles,
          baseFgGrid,
          baseBgGrid,
          origNonTileIds: nextSel.filter((id) => !id.startsWith('tile:')),
          origP1Spawn: activeLevel.p1Spawn ? { ...activeLevel.p1Spawn } : { x: 4, y: 20 },
          origP2Spawn: activeLevel.p2Spawn ? { ...activeLevel.p2Spawn } : { x: 2, y: 20 },
          moved: false,
        };
      } else {
        if (!e.shiftKey) setSelectedIds([]);
        setMarqueeBox({
          startX: world.x,
          startY: world.y,
          endX: world.x,
          endY: world.y,
        });
      }
      return;
    }

    const cell = getGridCoordsFromClientPos(e.clientX, e.clientY);
    if (!cell) return;

    if (toolMode === 'fill') {
      floodFillAt(cell.col, cell.row);
      return;
    }

    if (
      toolMode === 'ground_rect' ||
      toolMode === 'smart_water' ||
      toolMode === 'stamp_hill_up' ||
      toolMode === 'stamp_hill_down'
    ) {
      setRectStart(cell);
      return;
    }

    isDraggingPaintRef.current = true;
    setIsDraggingPaint(true);
    lastSwipedCellRef.current = { col: cell.col, row: cell.row };
    applyToolAt(cell.col, cell.row, false);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPanning) {
      const dx = (e.clientX - panOrigin.x) / cameraZoom;
      const dy = (e.clientY - panOrigin.y) / cameraZoom;
      const maxW = activeLevel.width * TILE_SIZE;
      const maxH = activeLevel.height * TILE_SIZE;
      setCamX(Math.max(160, Math.min(maxW - 160, panOrigin.cx - dx)));
      setCamY(Math.max(120, Math.min(maxH - 120, panOrigin.cy - dy)));
      return;
    }

    const world = getWorldCoordsFromClientPos(e.clientX, e.clientY);
    if (world) {
      setHoverWorld({ x: snapCoord(world.x), y: snapCoord(world.y) });
    }
    const cell = getGridCoordsFromClientPos(e.clientX, e.clientY);
    setHoverCell(cell);

    if (toolMode === 'select' && world) {
      if (resizeHandleRef.current.active) {
        const rh = resizeHandleRef.current;
        rh.moved = true;
        if (rh.kind === 'gimmick_corner') {
          const anchorX = rh.origX - rh.cornerX * (rh.origW / 2);
          const anchorY = rh.origY - rh.cornerY * (rh.origH / 2);
          const dragX = snapCoord(world.x);
          const dragY = snapCoord(world.y);
          const minSize = 32;
          const rawW = (dragX - anchorX) * rh.cornerX;
          const rawH = (dragY - anchorY) * rh.cornerY;
          const newW = Math.max(minSize, rawW);
          const newH = Math.max(minSize, rawH);
          const newCenterX = anchorX + rh.cornerX * (newW / 2);
          const newCenterY = anchorY + rh.cornerY * (newH / 2);
          commitLevelUpdate(
            {
              ...activeLevel,
              gimmicks: (activeLevel.gimmicks || []).map((g) =>
                g.id === rh.id
                  ? {
                      ...g,
                      x: Math.round(newCenterX),
                      y: Math.round(newCenterY),
                      width: Math.round(newW),
                      height: Math.round(newH),
                    }
                  : g
              ),
            },
            false
          );
        } else {
          const dist = Math.hypot(world.x - rh.centerX, world.y - rh.centerY);
          const snappedR = Math.max(24, Math.min(360, snapSize > 0 ? Math.round(dist / Math.max(8, snapSize / 2)) * Math.max(8, snapSize / 2) : Math.round(dist)));
          const ratioY = rh.origRadius > 0 ? rh.origRadiusY / rh.origRadius : 1;
          commitLevelUpdate(
            {
              ...activeLevel,
              curvedTiles: (activeLevel.curvedTiles || []).map((c) =>
                c.id === rh.id
                  ? {
                      ...c,
                      radius: snappedR,
                      radiusY: c.radiusY !== undefined ? Math.max(24, Math.round(snappedR * ratioY)) : undefined,
                    }
                  : c
              ),
            },
            false
          );
        }
        return;
      }

      if (dragObjectsRef.current.active) {
        const dx = world.x - dragObjectsRef.current.startWorldX;
        const dy = world.y - dragObjectsRef.current.startWorldY;
        const dCol = Math.round(dx / TILE_SIZE);
        const dRow = Math.round(dy / TILE_SIZE);
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2 || dCol !== 0 || dRow !== 0) {
          dragObjectsRef.current.moved = true;
        }
        const orig = dragObjectsRef.current.origPositions;
        const nextCurves = (activeLevel.curvedTiles || []).map((c) => {
          const p = orig.get(c.id);
          return p ? { ...c, x: snapCoord(p.x + dx), y: snapCoord(p.y + dy) } : c;
        });
        const nextGimmicks = (activeLevel.gimmicks || []).map((g) => {
          const p = orig.get(g.id);
          return p ? { ...g, x: snapCoord(p.x + dx), y: snapCoord(p.y + dy) } : g;
        });

        let nextGrid = activeLevel.grid;
        let nextBgGrid = activeLevel.bgGrid;
        let nextP1 = activeLevel.p1Spawn;
        let nextP2 = activeLevel.p2Spawn;

        if (dragObjectsRef.current.origTiles.length > 0) {
          const { effDCol, effDRow } = computeBoundedTileDelta(
            dragObjectsRef.current.origTiles,
            dCol,
            dRow,
            activeLevel.width,
            activeLevel.height
          );
          const updatedIds = [...dragObjectsRef.current.origNonTileIds];
          if (dragObjectsRef.current.baseFgGrid) {
            nextGrid = dragObjectsRef.current.baseFgGrid.map((r) => [...r]);
          }
          if (dragObjectsRef.current.baseBgGrid) {
            nextBgGrid = dragObjectsRef.current.baseBgGrid.map((r) => [...r]);
          }
          nextP1 = { ...dragObjectsRef.current.origP1Spawn };
          nextP2 = { ...dragObjectsRef.current.origP2Spawn };

          for (const ot of dragObjectsRef.current.origTiles) {
            const nc = ot.col + effDCol;
            const nr = ot.row + effDRow;
            if (ot.layer === 'fg' && nextGrid[nr]) {
              nextGrid[nr][nc] = ot.tile;
              if (ot.tile === TileType.SPAWN_P1) nextP1 = { x: nc, y: nr };
              if (ot.tile === TileType.SPAWN_P2) nextP2 = { x: nc, y: nr };
            } else if (ot.layer === 'bg' && nextBgGrid && nextBgGrid[nr]) {
              nextBgGrid[nr][nc] = ot.tile;
            }
            updatedIds.push(makeTileSelectionId(ot.layer, nc, nr));
          }
          setSelectedIds(updatedIds);
        }

        commitLevelUpdate(
          {
            ...activeLevel,
            grid: nextGrid,
            bgGrid: nextBgGrid,
            curvedTiles: nextCurves,
            gimmicks: nextGimmicks,
            p1Spawn: nextP1,
            p2Spawn: nextP2,
          },
          false
        );
        return;
      }
      if (marqueeBox) {
        setMarqueeBox((prev) => (prev ? { ...prev, endX: world.x, endY: world.y } : null));
        return;
      }
    }

    if (isDraggingPaintRef.current && cell && (toolMode === 'brush' || toolMode === 'erase')) {
      const prevCell = lastSwipedCellRef.current;
      if (
        (!prevCell || prevCell.col !== cell.col || prevCell.row !== cell.row) &&
        selectedTile !== TileType.LOOP_HEAD &&
        selectedTile !== TileType.ONE_WAY_DOOR
      ) {
        const lineCells = prevCell
          ? getBresenhamCells(prevCell.col, prevCell.row, cell.col, cell.row).slice(1)
          : [cell];
        lastSwipedCellRef.current = { col: cell.col, row: cell.row };
        if (lineCells.length > 0) {
          applyToolCells(lineCells, false);
        }
      }
    }
  };

  const handleMouseUp = () => {
    if (toolMode === 'select') {
      if (resizeHandleRef.current.active) {
        if (resizeHandleRef.current.moved) {
          pushSnapshot(draftLevelRef.current);
        }
        resizeHandleRef.current = { active: false };
      }
      if (dragObjectsRef.current.active) {
        if (dragObjectsRef.current.moved) {
          pushSnapshot(draftLevelRef.current);
        }
        dragObjectsRef.current.active = false;
        dragObjectsRef.current.moved = false;
      }
      if (marqueeBox) {
        const minX = Math.min(marqueeBox.startX, marqueeBox.endX);
        const maxX = Math.max(marqueeBox.startX, marqueeBox.endX);
        const minY = Math.min(marqueeBox.startY, marqueeBox.endY);
        const maxY = Math.max(marqueeBox.startY, marqueeBox.endY);
        if (maxX - minX > 6 || maxY - minY > 6) {
          const found: string[] = [];
          for (const c of activeLevel.curvedTiles || []) {
            if (c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY) found.push(c.id);
          }
          for (const g of activeLevel.gimmicks || []) {
            if (g.x >= minX && g.x <= maxX && g.y >= minY && g.y <= maxY) found.push(g.id);
          }

          // Also include grid tiles (loops, rings, ground, badniks, etc.) inside marquee box
          const minC = Math.max(0, Math.floor(minX / TILE_SIZE));
          const maxC = Math.min(activeLevel.width - 1, Math.floor(maxX / TILE_SIZE));
          const minR = Math.max(0, Math.floor(minY / TILE_SIZE));
          const maxR = Math.min(activeLevel.height - 1, Math.floor(maxY / TILE_SIZE));
          for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
              if (editorLayer === 'background' && activeLevel.bgGrid) {
                const bt = activeLevel.bgGrid[r]?.[c];
                if (bt !== undefined && bt !== TileType.EMPTY) {
                  found.push(makeTileSelectionId('bg', c, r));
                }
              } else {
                const ft = activeLevel.grid[r]?.[c];
                if (ft !== undefined && ft !== TileType.EMPTY) {
                  found.push(makeTileSelectionId('fg', c, r));
                }
              }
            }
          }
          setSelectedIds((prev) => Array.from(new Set([...prev, ...found])));
        }
        setMarqueeBox(null);
      }
      setIsPanning(false);
      return;
    }

    if (toolMode === 'smart_water' && rectStart) {
      const target = hoverCell || rectStart;
      const isSingleClick = rectStart.col === target.col && rectStart.row === target.row;
      const minC = Math.min(rectStart.col, target.col);
      const maxC = isSingleClick
        ? Math.min(activeLevel.width - 1, minC + 5)
        : Math.max(rectStart.col, target.col);
      const minR = Math.min(rectStart.row, target.row);
      const maxR = isSingleClick
        ? Math.min(activeLevel.height - 1, minR + 3)
        : Math.max(rectStart.row, target.row);

      const width = (maxC - minC + 1) * TILE_SIZE;
      const height = (maxR - minR + 1) * TILE_SIZE;
      const cx = minC * TILE_SIZE + width / 2;
      const cy = minR * TILE_SIZE + height / 2;

      const waterTpl =
        CLASSIC_GIMMICK_PRESETS.find((p) => p.type === 'water_zone') || CLASSIC_GIMMICK_PRESETS[0];
      const id = `gim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const created: GimmickObject = {
        ...JSON.parse(JSON.stringify(waterTpl.defaults)),
        id,
        x: cx,
        y: cy,
        width,
        height,
      };
      commitLevelUpdate({
        ...activeLevel,
        gimmicks: [...(activeLevel.gimmicks || []), created],
      });
      setSelectedIds([id]);
    } else if (
      (toolMode === 'stamp_hill_up' || toolMode === 'stamp_hill_down') &&
      rectStart
    ) {
      const target = hoverCell || rectStart;
      const cells = computeSmartSlopeCells(
        rectStart.col,
        rectStart.row,
        target.col,
        target.row,
        toolMode === 'stamp_hill_up' ? 'up' : 'down',
        activeLevel.grid,
        activeLevel.height,
        activeLevel.width,
        slopeStyle
      );
      const nextGrid = activeLevel.grid.map((r) => [...r]);
      for (const item of cells) {
        if (
          item.row >= 0 &&
          item.row < activeLevel.height &&
          item.col >= 0 &&
          item.col < activeLevel.width
        ) {
          while (nextGrid.length <= item.row) {
            nextGrid.push(Array(activeLevel.width).fill(TileType.EMPTY));
          }
          nextGrid[item.row][item.col] = item.tile;
        }
      }
      commitLevelUpdate({ ...activeLevel, grid: nextGrid });
    } else if (toolMode === 'ground_rect' && rectStart && hoverCell) {
      const minC = Math.min(rectStart.col, hoverCell.col);
      const maxC = Math.max(rectStart.col, hoverCell.col);
      const minR = Math.min(rectStart.row, hoverCell.row);
      const maxR = Math.max(rectStart.row, hoverCell.row);

      if (editorLayer === 'background') {
        const nextBgGrid = (
          activeLevel.bgGrid && activeLevel.bgGrid.length === activeLevel.height
            ? activeLevel.bgGrid.map((r) => [...r])
            : Array.from({ length: activeLevel.height }, () =>
                Array(activeLevel.width).fill(TileType.EMPTY)
              )
        );
        for (let r = minR; r <= maxR; r++) {
          while (nextBgGrid.length <= r) {
            nextBgGrid.push(Array(activeLevel.width).fill(TileType.EMPTY));
          }
          for (let c = minC; c <= maxC; c++) {
            if (nextBgGrid[r] && c < activeLevel.width) {
              nextBgGrid[r][c] = selectedTile || TileType.BG_BRICK;
            }
          }
        }
        commitLevelUpdate({ ...activeLevel, bgGrid: nextBgGrid });
      } else {
        const nextGrid = activeLevel.grid.map((r) => [...r]);
        for (let r = minR; r <= maxR; r++) {
          while (nextGrid.length <= r) {
            nextGrid.push(Array(activeLevel.width).fill(TileType.EMPTY));
          }
          for (let c = minC; c <= maxC; c++) {
            if (nextGrid[r] && c < activeLevel.width) {
              nextGrid[r][c] = r === minR ? TileType.GROUND_TOP : TileType.GROUND_DEEP;
            }
          }
        }
        commitLevelUpdate({ ...activeLevel, grid: nextGrid });
      }
    } else if (isDraggingPaintRef.current) {
      isDraggingPaintRef.current = false;
      pushSnapshot(draftLevelRef.current);
    }

    isDraggingPaintRef.current = false;
    setRectStart(null);
    setIsDraggingPaint(false);
    setIsPanning(false);
    lastSwipedCellRef.current = null;
  };

  const handleMouseUpRef = useRef<() => void>(() => {});
  handleMouseUpRef.current = handleMouseUp;

  useEffect(() => {
    const handleGlobalRelease = () => {
      if (
        isDraggingPaintRef.current ||
        dragObjectsRef.current.active ||
        resizeHandleRef.current.active ||
        marqueeBox ||
        rectStart
      ) {
        handleMouseUpRef.current();
      } else {
        setIsPanning(false);
      }
    };
    window.addEventListener('mouseup', handleGlobalRelease);
    window.addEventListener('touchend', handleGlobalRelease);
    return () => {
      window.removeEventListener('mouseup', handleGlobalRelease);
      window.removeEventListener('touchend', handleGlobalRelease);
    };
  }, [marqueeBox, rectStart]);

  // Mobile Touch Support
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (
      e.touches.length >= 2 ||
      (!swipeToPlaceMode &&
        toolMode !== 'place_curve' &&
        toolMode !== 'place_gimmick' &&
        toolMode !== 'select' &&
        toolMode !== 'smart_water') ||
      toolMode === 'pan_camera'
    ) {
      const t = e.touches[0];
      setIsPanning(true);
      setPanOrigin({ x: t.clientX, y: t.clientY, cx: camX, cy: camY });
      return;
    }

    const t = e.touches[0];
    const world = getWorldCoordsFromClientPos(t.clientX, t.clientY);
    if (toolMode === 'place_curve' && world) {
      placeCurveAt(world.x, world.y);
      return;
    }
    if (toolMode === 'place_gimmick' && world) {
      placeGimmickAt(world.x, world.y);
      return;
    }
    if (toolMode === 'select' && world) {
      const hitId = hitTestObjectAt(world.x, world.y);
      if (hitId) {
        const nextSel = selectedIds.includes(hitId) ? [...selectedIds] : [hitId];
        setSelectedIds(nextSel);
        const orig = new Map<string, { x: number; y: number }>();
        const selSet = new Set(nextSel);
        for (const c of activeLevel.curvedTiles || []) {
          if (selSet.has(c.id)) orig.set(c.id, { x: c.x, y: c.y });
        }
        for (const g of activeLevel.gimmicks || []) {
          if (selSet.has(g.id)) orig.set(g.id, { x: g.x, y: g.y });
        }
        const origTiles: ClipboardTileEntry[] = [];
        for (const id of nextSel) {
          const parsed = parseTileSelectionId(id);
          if (!parsed) continue;
          const tVal =
            parsed.layer === 'fg'
              ? activeLevel.grid[parsed.row]?.[parsed.col]
              : activeLevel.bgGrid?.[parsed.row]?.[parsed.col];
          if (tVal !== undefined && tVal !== TileType.EMPTY) {
            origTiles.push({ layer: parsed.layer, col: parsed.col, row: parsed.row, tile: tVal });
          }
        }
        let baseFgGrid: number[][] | null = null;
        if (origTiles.some((ot) => ot.layer === 'fg')) {
          baseFgGrid = activeLevel.grid.map((r) => [...r]);
          for (const ot of origTiles) {
            if (ot.layer === 'fg' && baseFgGrid[ot.row]) baseFgGrid[ot.row][ot.col] = TileType.EMPTY;
          }
        }
        let baseBgGrid: number[][] | null = null;
        if (origTiles.some((ot) => ot.layer === 'bg') && activeLevel.bgGrid) {
          baseBgGrid = activeLevel.bgGrid.map((r) => [...r]);
          for (const ot of origTiles) {
            if (ot.layer === 'bg' && baseBgGrid[ot.row]) baseBgGrid[ot.row][ot.col] = TileType.EMPTY;
          }
        }
        dragObjectsRef.current = {
          active: true,
          startWorldX: world.x,
          startWorldY: world.y,
          origPositions: orig,
          origTiles,
          baseFgGrid,
          baseBgGrid,
          origNonTileIds: nextSel.filter((id) => !id.startsWith('tile:')),
          origP1Spawn: activeLevel.p1Spawn ? { ...activeLevel.p1Spawn } : { x: 4, y: 20 },
          origP2Spawn: activeLevel.p2Spawn ? { ...activeLevel.p2Spawn } : { x: 2, y: 20 },
          moved: false,
        };
      } else {
        setSelectedIds([]);
        setMarqueeBox({
          startX: world.x,
          startY: world.y,
          endX: world.x,
          endY: world.y,
        });
      }
      return;
    }

    if (toolMode === 'eyedropper' && world) {
      eyedropSampleAt(world.x, world.y);
      return;
    }

    const cell = getGridCoordsFromClientPos(t.clientX, t.clientY);
    if (!cell) return;
    setHoverCell(cell);

    if (toolMode === 'fill') {
      floodFillAt(cell.col, cell.row);
      return;
    }

    if (
      toolMode === 'ground_rect' ||
      toolMode === 'smart_water' ||
      toolMode === 'stamp_hill_up' ||
      toolMode === 'stamp_hill_down'
    ) {
      setRectStart(cell);
      return;
    }

    isDraggingPaintRef.current = true;
    setIsDraggingPaint(true);
    lastSwipedCellRef.current = { col: cell.col, row: cell.row };
    applyToolAt(cell.col, cell.row, false);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const world = getWorldCoordsFromClientPos(t.clientX, t.clientY);
    if (toolMode === 'select' && world) {
      if (dragObjectsRef.current.active) {
        const dx = world.x - dragObjectsRef.current.startWorldX;
        const dy = world.y - dragObjectsRef.current.startWorldY;
        const dCol = Math.round(dx / TILE_SIZE);
        const dRow = Math.round(dy / TILE_SIZE);
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2 || dCol !== 0 || dRow !== 0) {
          dragObjectsRef.current.moved = true;
        }
        const orig = dragObjectsRef.current.origPositions;
        const nextCurves = (activeLevel.curvedTiles || []).map((c) => {
          const p = orig.get(c.id);
          return p ? { ...c, x: snapCoord(p.x + dx), y: snapCoord(p.y + dy) } : c;
        });
        const nextGimmicks = (activeLevel.gimmicks || []).map((g) => {
          const p = orig.get(g.id);
          return p ? { ...g, x: snapCoord(p.x + dx), y: snapCoord(p.y + dy) } : g;
        });
        let nextGrid = activeLevel.grid;
        let nextBgGrid = activeLevel.bgGrid;
        let nextP1 = activeLevel.p1Spawn;
        let nextP2 = activeLevel.p2Spawn;
        if (dragObjectsRef.current.origTiles.length > 0) {
          const { effDCol, effDRow } = computeBoundedTileDelta(
            dragObjectsRef.current.origTiles,
            dCol,
            dRow,
            activeLevel.width,
            activeLevel.height
          );
          const updatedIds = [...dragObjectsRef.current.origNonTileIds];
          if (dragObjectsRef.current.baseFgGrid) {
            nextGrid = dragObjectsRef.current.baseFgGrid.map((r) => [...r]);
          }
          if (dragObjectsRef.current.baseBgGrid) {
            nextBgGrid = dragObjectsRef.current.baseBgGrid.map((r) => [...r]);
          }
          nextP1 = { ...dragObjectsRef.current.origP1Spawn };
          nextP2 = { ...dragObjectsRef.current.origP2Spawn };
          for (const ot of dragObjectsRef.current.origTiles) {
            const nc = ot.col + effDCol;
            const nr = ot.row + effDRow;
            if (ot.layer === 'fg' && nextGrid[nr]) {
              nextGrid[nr][nc] = ot.tile;
              if (ot.tile === TileType.SPAWN_P1) nextP1 = { x: nc, y: nr };
              if (ot.tile === TileType.SPAWN_P2) nextP2 = { x: nc, y: nr };
            } else if (ot.layer === 'bg' && nextBgGrid && nextBgGrid[nr]) {
              nextBgGrid[nr][nc] = ot.tile;
            }
            updatedIds.push(makeTileSelectionId(ot.layer, nc, nr));
          }
          setSelectedIds(updatedIds);
        }
        commitLevelUpdate(
          {
            ...activeLevel,
            grid: nextGrid,
            bgGrid: nextBgGrid,
            curvedTiles: nextCurves,
            gimmicks: nextGimmicks,
            p1Spawn: nextP1,
            p2Spawn: nextP2,
          },
          false
        );
        return;
      }
      if (marqueeBox) {
        setMarqueeBox((prev) => (prev ? { ...prev, endX: world.x, endY: world.y } : null));
        return;
      }
    }

    if (isPanning || e.touches.length >= 2 || !swipeToPlaceMode || toolMode === 'pan_camera') {
      const dx = (t.clientX - panOrigin.x) / cameraZoom;
      const dy = (t.clientY - panOrigin.y) / cameraZoom;
      const maxW = activeLevel.width * TILE_SIZE;
      const maxH = activeLevel.height * TILE_SIZE;
      setCamX(Math.max(160, Math.min(maxW - 160, panOrigin.cx - dx)));
      setCamY(Math.max(120, Math.min(maxH - 120, panOrigin.cy - dy)));
      return;
    }

    const cell = getGridCoordsFromClientPos(t.clientX, t.clientY);
    setHoverCell(cell);

    if (isDraggingPaintRef.current && cell && (toolMode === 'brush' || toolMode === 'erase')) {
      const prevCell = lastSwipedCellRef.current;
      if (
        (!prevCell || prevCell.col !== cell.col || prevCell.row !== cell.row) &&
        selectedTile !== TileType.LOOP_HEAD &&
        selectedTile !== TileType.ONE_WAY_DOOR
      ) {
        const lineCells = prevCell
          ? getBresenhamCells(prevCell.col, prevCell.row, cell.col, cell.row).slice(1)
          : [cell];
        lastSwipedCellRef.current = { col: cell.col, row: cell.row };
        if (lineCells.length > 0) {
          applyToolCells(lineCells, false);
        }
      }
    }
  };

  const handleTouchEnd = () => {
    handleMouseUp();
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setCameraZoom((z) => Math.max(0.4, Math.min(2.5, Number((z + delta).toFixed(2)))));
    }
  };

  const jumpCameraToGoal = () => {
    for (let r = 0; r < activeLevel.height; r++) {
      for (let c = 0; c < activeLevel.width; c++) {
        if (activeLevel.grid[r]?.[c] === TileType.GOAL_POST) {
          setCamX(Math.max(200, c * TILE_SIZE));
          setCamY(Math.max(160, r * TILE_SIZE - 40));
          return;
        }
      }
    }
    setCamX(Math.max(200, (activeLevel.width - 12) * TILE_SIZE));
  };

  const handleCreateNewLevel = () => {
    const width = 160;
    const height = 32;
    const grid = Array.from({ length: height }, () => Array(width).fill(TileType.EMPTY));
    for (let x = 0; x < 48; x++) {
      grid[24][x] = TileType.GROUND_TOP;
      for (let y = 25; y < height; y++) grid[y][x] = TileType.GROUND_DEEP;
    }
    grid[23][4] = TileType.SPAWN_P1;
    grid[23][2] = TileType.SPAWN_P2;
    grid[23][42] = TileType.GOAL_POST;

    const newLevel: LevelData = {
      id: `custom-act-${Date.now().toString().slice(-4)}`,
      name: `Custom Zone`,
      act: levels.length + 1,
      author: 'Level Designer',
      width,
      height,
      tilesetId: activeTileset.id,
      grid,
      curvedTiles: [],
      gimmicks: [],
      p1Spawn: { x: 4, y: 22 },
      p2Spawn: { x: 2, y: 22 },
    };
    onCreateLevel(newLevel);
    onSelectLevel(newLevel.id);
  };

  const handleResizeLevel = (newWidth: number, newHeight: number = activeLevel.height) => {
    const clampedW = Math.max(64, Math.min(640, Math.round(newWidth)));
    const clampedH = Math.max(24, Math.min(255, Math.round(newHeight)));
    if (clampedW === activeLevel.width && clampedH === activeLevel.height) return;

    const nextGrid: number[][] = Array.from({ length: clampedH }, (_, r) =>
      Array.from({ length: clampedW }, (__, c) => {
        if (
          r < activeLevel.grid.length &&
          activeLevel.grid[r] &&
          c < activeLevel.grid[r].length
        ) {
          return activeLevel.grid[r][c];
        }
        return TileType.EMPTY;
      })
    );

    const nextBgGrid: number[][] = Array.from({ length: clampedH }, (_, r) =>
      Array.from({ length: clampedW }, (__, c) => {
        if (
          activeLevel.bgGrid &&
          r < activeLevel.bgGrid.length &&
          activeLevel.bgGrid[r] &&
          c < (activeLevel.bgGrid[r]?.length || 0)
        ) {
          return activeLevel.bgGrid[r][c];
        }
        return TileType.EMPTY;
      })
    );

    const maxScrollX = Math.max(300, clampedW * TILE_SIZE - 300);
    const maxScrollY = Math.max(160, clampedH * TILE_SIZE - 160);
    setCamX((prev) => Math.min(prev, maxScrollX));
    setCamY((prev) => Math.min(prev, maxScrollY));

    commitLevelUpdate({
      ...activeLevel,
      width: clampedW,
      height: clampedH,
      grid: nextGrid,
      bgGrid: nextBgGrid,
    });
  };

  const handleExportLevel = () => {
    onExportStagePackage(activeLevel.id);
  };

  const handleImportLevel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportStagePackage(String(reader.result));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Update helpers for selected Curved Tile or Gimmick
  const selectedCurve =
    selectedIds.length === 1
      ? (activeLevel.curvedTiles || []).find((c) => c.id === selectedIds[0]) || null
      : null;

  const selectedGimmick =
    selectedIds.length === 1
      ? (activeLevel.gimmicks || []).find((g) => g.id === selectedIds[0]) || null
      : null;

  const updateSelectedCurve = (patch: Partial<CurvedTerrainPiece>) => {
    if (!selectedCurve) return;
    commitLevelUpdate({
      ...activeLevel,
      curvedTiles: (activeLevel.curvedTiles || []).map((c) =>
        c.id === selectedCurve.id ? { ...c, ...patch } : c
      ),
    });
  };

  const updateSelectedGimmick = (patch: Partial<GimmickObject>) => {
    if (!selectedGimmick) return;
    commitLevelUpdate({
      ...activeLevel,
      gimmicks: (activeLevel.gimmicks || []).map((g) =>
        g.id === selectedGimmick.id ? { ...g, ...patch } : g
      ),
    });
  };

  const connectSelectedCurveToNearest = () => {
    if (!selectedCurve) return;
    const others = (activeLevel.curvedTiles || []).filter((c) => c.id !== selectedCurve.id);
    if (others.length === 0) return;

    const myEnds = getCurveEndpoints(selectedCurve);
    let bestShiftX = 0;
    let bestShiftY = 0;
    let bestDist = Infinity;

    for (const other of others) {
      const otherEnds = getCurveEndpoints(other);
      const pairs = [
        [myEnds.start, otherEnds.end],
        [myEnds.start, otherEnds.start],
        [myEnds.end, otherEnds.start],
        [myEnds.end, otherEnds.end],
      ];
      for (const [mine, theirs] of pairs) {
        const d = Math.hypot(theirs.x - mine.x, theirs.y - mine.y);
        if (d < bestDist) {
          bestDist = d;
          bestShiftX = theirs.x - mine.x;
          bestShiftY = theirs.y - mine.y;
        }
      }
    }

    if (Number.isFinite(bestDist)) {
      updateSelectedCurve({
        x: Math.round(selectedCurve.x + bestShiftX),
        y: Math.round(selectedCurve.y + bestShiftY),
      });
    }
  };

  const duplicateAndChainCurve = () => {
    if (!selectedCurve) return;
    const ends = getCurveEndpoints(selectedCurve);
    const id = `curve_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const clone: CurvedTerrainPiece = {
      ...JSON.parse(JSON.stringify(selectedCurve)),
      id,
    };
    const cloneEnds = getCurveEndpoints(clone);
    const shiftX = ends.end.x - cloneEnds.start.x;
    const shiftY = ends.end.y - cloneEnds.start.y;
    clone.x = Math.round(clone.x + (Math.hypot(shiftX, shiftY) > 4 ? shiftX : selectedCurve.radius * 2));
    clone.y = Math.round(clone.y + (Math.hypot(shiftX, shiftY) > 4 ? shiftY : 0));

    commitLevelUpdate({
      ...activeLevel,
      curvedTiles: [...(activeLevel.curvedTiles || []), clone],
    });
    setSelectedIds([id]);
  };

  const cycleGridSnap = () => {
    setSnapSize((s) => (s === 32 ? 16 : s === 16 ? 0 : 32));
  };

  return (
    <div className="max-w-[1440px] mx-auto px-5 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Sidebar: Stage Blueprint, Tools, & Categorized Palette */}
      <div className="lg:col-span-3 space-y-4">
        {/* Stage & Tileset Configuration */}
        <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Stage Blueprint</h2>
            <button
              onClick={handleCreateNewLevel}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Stage
            </button>
          </div>

          <div className="space-y-2">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Active Level</label>
              <select
                value={activeLevel.id}
                onChange={(e) => onSelectLevel(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F19] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-blue-500"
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
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Zone Title</label>
                <input
                  type="text"
                  value={activeLevel.name}
                  onChange={(e) =>
                    commitLevelUpdate({ ...activeLevel, name: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Act #</label>
                <input
                  type="number"
                  min={1}
                  max={9}
                  value={activeLevel.act}
                  onChange={(e) =>
                    commitLevelUpdate({
                      ...activeLevel,
                      act: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F19] border border-slate-800 rounded-lg text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Assigned Tileset</label>
              <select
                value={activeLevel.tilesetId}
                onChange={(e) =>
                  commitLevelUpdate({ ...activeLevel, tilesetId: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs bg-[#0B0F19] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-blue-500"
              >
                {tilesets.map((ts) => (
                  <option key={ts.id} value={ts.id}>
                    {ts.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Width & Height */}
            <div className="pt-1 space-y-2">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-400">Width (Tiles)</span>
                  <span className="font-mono text-blue-400 font-semibold tabular-nums">
                    {activeLevel.width} ({activeLevel.width * TILE_SIZE}px)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleResizeLevel(activeLevel.width - 32, activeLevel.height)}
                    disabled={activeLevel.width <= 64}
                    className="px-2 py-1 text-xs font-mono bg-[#0B0F19] hover:bg-slate-800 disabled:opacity-40 border border-slate-800 rounded text-slate-300 cursor-pointer"
                  >
                    -32
                  </button>
                  <input
                    type="number"
                    min={64}
                    max={640}
                    step={16}
                    value={draftWidth}
                    onChange={(e) => setDraftWidth(e.target.value)}
                    onBlur={() => {
                      const parsed = parseInt(draftWidth, 10);
                      if (!Number.isNaN(parsed) && parsed >= 64) {
                        handleResizeLevel(parsed, activeLevel.height);
                      } else {
                        setDraftWidth(String(activeLevel.width));
                      }
                    }}
                    className="w-full px-2 py-1 text-xs text-center font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                  />
                  <button
                    onClick={() => handleResizeLevel(activeLevel.width + 32, activeLevel.height)}
                    disabled={activeLevel.width >= 640}
                    className="px-2 py-1 text-xs font-mono bg-blue-600/20 hover:bg-blue-600/40 border border-blue-500/40 rounded text-blue-300 font-semibold cursor-pointer"
                  >
                    +32
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-400">Height (Max 255)</span>
                  <span className="font-mono text-emerald-400 font-semibold tabular-nums">
                    {activeLevel.height} / 255 rows
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleResizeLevel(activeLevel.width, activeLevel.height - 16)}
                    disabled={activeLevel.height <= 24}
                    className="px-2 py-1 text-xs font-mono bg-[#0B0F19] hover:bg-slate-800 disabled:opacity-40 border border-slate-800 rounded text-slate-300 cursor-pointer"
                  >
                    -16
                  </button>
                  <input
                    type="number"
                    min={24}
                    max={255}
                    step={1}
                    value={draftHeight}
                    onChange={(e) => setDraftHeight(e.target.value)}
                    onBlur={() => {
                      const parsed = parseInt(draftHeight, 10);
                      if (!Number.isNaN(parsed) && parsed >= 24) {
                        handleResizeLevel(activeLevel.width, parsed);
                      } else {
                        setDraftHeight(String(activeLevel.height));
                      }
                    }}
                    className="w-full px-2 py-1 text-xs text-center font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                  />
                  <button
                    onClick={() => handleResizeLevel(activeLevel.width, activeLevel.height + 32)}
                    disabled={activeLevel.height >= 255}
                    className="px-2 py-1 text-xs font-mono bg-emerald-600/20 hover:bg-emerald-600/40 border border-emerald-500/40 rounded text-emerald-300 font-semibold cursor-pointer"
                  >
                    +32
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center gap-1.5">
            <button
              onClick={handleExportLevel}
              className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-semibold bg-blue-600/20 hover:bg-blue-600/35 text-blue-200 border border-blue-500/40 rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Stage
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border border-emerald-500/40 rounded-md transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Stage
            </button>
            {levels.length > 1 && activeLevel.id !== 'death-egg-zone' && (
              <button
                onClick={() => onDeleteLevel(activeLevel.id)}
                className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-800 rounded-md transition-colors cursor-pointer"
                title="Delete stage"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.stage.json"
              onChange={handleImportLevel}
              className="hidden"
            />
          </div>

          {onUndoAllEditorChanges && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              {!confirmUndoAllLevels ? (
                <button
                  type="button"
                  onClick={() => setConfirmUndoAllLevels(true)}
                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold bg-amber-600/15 hover:bg-amber-600/30 text-amber-200 border border-amber-500/40 rounded-md transition-colors cursor-pointer"
                  title="Undo all level and special stage editor changes and restore any deleted default levels"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Undo All Editor Changes &amp; Deleted Default Levels</span>
                </button>
              ) : (
                <div className="bg-amber-950/40 border border-amber-500/50 rounded-lg p-2.5 space-y-2">
                  <div className="text-[11px] font-semibold text-amber-200 leading-snug">
                    Undo all level &amp; special stage edits and restore deleted default stages? (Emeralds &amp; Lives stay saved.)
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmUndoAllLevels(false);
                        onUndoAllEditorChanges();
                      }}
                      className="flex-1 py-1 text-[11px] font-bold bg-amber-600 hover:bg-amber-500 text-white rounded cursor-pointer"
                    >
                      Confirm Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUndoAllLevels(false)}
                      className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Tools & Layer Controls */}
        <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-300">Editor Tools &amp; Layers</h3>
            <button
              onClick={() => setSwipeToPlaceMode((v) => !v)}
              className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded border cursor-pointer ${
                swipeToPlaceMode
                  ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                  : 'bg-[#0B0F19] border-slate-700 text-slate-400'
              }`}
            >
              <Smartphone className="w-3 h-3" />
              <span>Swipe: {swipeToPlaceMode ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B0F19] rounded-lg border border-slate-800">
            <button
              onClick={() => setEditorLayer('foreground')}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                editorLayer === 'foreground'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Foreground Layer
            </button>
            <button
              onClick={() => setEditorLayer('background')}
              className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                editorLayer === 'background'
                  ? 'bg-purple-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Background Layer
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => setToolMode('select')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'select'
                  ? 'bg-cyan-600 border-cyan-400 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Select, Multi-Select (Marquee / Shift), Drag-Move & Resize (Hotkey: V)"
            >
              <MousePointer className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Select / Move</span>
            </button>
            <button
              onClick={() => setToolMode('brush')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'brush'
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Paint Selected Tile (Hotkey: B · Alt+Click to Sample)"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Tile Brush</span>
            </button>
            <button
              onClick={() => setToolMode('erase')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'erase'
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Erase Tiles (Hotkey: E)"
            >
              <Eraser className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Eraser</span>
            </button>
            <button
              onClick={() => setToolMode('fill')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'fill'
                  ? 'bg-teal-600 border-teal-400 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Flood Fill Region with Selected Tile (Hotkey: F)"
            >
              <PaintBucket className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Flood Fill</span>
            </button>
            <button
              onClick={() => setToolMode('eyedropper')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'eyedropper'
                  ? 'bg-violet-600 border-violet-400 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Sample Tile / Curve / Gimmick from Canvas (Hotkey: I or Alt+Click)"
            >
              <Pipette className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Eyedropper</span>
            </button>
            <button
              onClick={() => setToolMode('pan_camera')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'pan_camera'
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Drag to Pan Camera (Hotkey: H)"
            >
              <Hand className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Pan Camera</span>
            </button>
            <button
              onClick={() => setToolMode('ground_rect')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'ground_rect'
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <Square className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Ground Box</span>
            </button>
            <button
              onClick={() => setToolMode('stamp_ring_arc')}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'stamp_ring_arc'
                  ? 'bg-amber-600 border-amber-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Ring Arc</span>
            </button>
            <button
              onClick={() => setToolMode('stamp_hill_up')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'stamp_hill_up'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Click to extend/stamp smart Slope Up, or click & drag for any ramp angle (26° / 45°)"
            >
              <span className="truncate">↗ Slope Up</span>
            </button>
            <button
              onClick={() => setToolMode('stamp_hill_down')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'stamp_hill_down'
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="Click to extend/stamp smart Slope Down, or click & drag for any ramp angle (26° / 45°)"
            >
              <span className="truncate">↘ Slope Down</span>
            </button>
            {(toolMode === 'stamp_hill_up' || toolMode === 'stamp_hill_down') && (
              <div className="col-span-2 bg-emerald-950/40 border border-emerald-500/35 rounded-lg p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] text-emerald-300 font-semibold">
                  <span>Smart Slope Mode</span>
                  <span className="text-emerald-400/80">Click or Drag!</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['auto', 'Auto Angle'],
                      ['gentle26', '26° Smooth'],
                      ['steep45', '45° Steep'],
                    ] as const
                  ).map(([modeKey, label]) => (
                    <button
                      key={modeKey}
                      onClick={() => setSlopeStyle(modeKey)}
                      className={`py-1 px-1.5 text-[10px] font-bold rounded transition-colors cursor-pointer ${
                        slopeStyle === modeKey
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-[#0B0F19] text-slate-300 hover:text-white border border-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              onClick={() => setToolMode('smart_water')}
              className={`col-span-2 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'smart_water'
                  ? 'bg-sky-600 border-sky-400 text-white shadow-inner'
                  : 'bg-[#0B0F19] border-slate-800 text-sky-300 hover:border-sky-500/60'
              }`}
              title="Smart Water: Click one tile and drag to another to create a custom Water Zone between them!"
            >
              <Waves className="w-3.5 h-3.5 shrink-0" />
              <span>Smart Water (Drag Area)</span>
            </button>
            <button
              onClick={() => setToolMode('stamp_loop_runway')}
              className={`col-span-2 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                toolMode === 'stamp_loop_runway'
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-blue-400 hover:border-blue-500/60'
              }`}
            >
              <span>Stamp: 360° Loop-de-Loop Runway</span>
            </button>
          </div>
        </div>

        {/* Categorized Palette: Terrain | Curved Tiles | 8 Gimmicks | Tile Gimmicks | Items | Badniks | BG | Custom */}
        <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F19] rounded-lg border border-slate-800">
            {(
              [
                ['terrain', 'Terrain Tiles'],
                ['curved', 'Curved Tiles'],
                ['classic_gimmicks', '8 Sonic Gimmicks'],
                ['gimmicks', 'Tile Gimmicks'],
                ['items', 'Items & Spawns'],
                ['badniks', 'Badniks'],
                ['background', 'BG Tiles'],
                ['custom', 'White Blocks'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                onClick={() => {
                  setActiveCategory(cat);
                  if (cat === 'curved') setToolMode('place_curve');
                  else if (cat === 'classic_gimmicks') setToolMode('place_gimmick');
                  else if (toolMode === 'place_curve' || toolMode === 'place_gimmick') {
                    setToolMode('brush');
                  }
                }}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer truncate ${
                  activeCategory === cat
                    ? cat === 'curved'
                      ? 'bg-cyan-600 text-white'
                      : cat === 'classic_gimmicks'
                      ? 'bg-amber-600 text-white'
                      : 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={paletteSearch}
              onChange={(e) => setPaletteSearch(e.target.value)}
              placeholder="Search tiles, rings, badniks, curves..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#0B0F19] border border-slate-800 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            {paletteSearch && (
              <button
                type="button"
                onClick={() => setPaletteSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {paletteSearch.trim() !== '' ? (
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {PALETTE_ITEMS.filter(
                (item, idx, arr) =>
                  item.label.toLowerCase().includes(paletteSearch.toLowerCase()) &&
                  arr.findIndex((other) => other.type === item.type) === idx
              ).map((item) => {
                const isSelected = toolMode === 'brush' && selectedTile === item.type;
                return (
                  <button
                    key={`search-${item.type}`}
                    onClick={() => {
                      setSelectedTile(item.type);
                      setToolMode('brush');
                    }}
                    className={`w-full flex items-center gap-2 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/25 border-blue-500 text-white'
                        : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20"
                      style={{ backgroundColor: item.swatch }}
                    />
                    <span className="text-xs font-medium truncate flex-1">{item.label}</span>
                    <span className="text-[10px] font-mono text-slate-500 uppercase">
                      {item.category}
                    </span>
                  </button>
                );
              })}
              {CURVE_PRESETS.filter((cp) =>
                cp.label.toLowerCase().includes(paletteSearch.toLowerCase())
              ).map((cp) => (
                <button
                  key={`search-curve-${cp.key}`}
                  onClick={() => {
                    setSelectedCurvePresetKey(cp.key);
                    setActiveCategory('curved');
                    setToolMode('place_curve');
                  }}
                  className="w-full flex items-center gap-2 p-2 rounded-lg border bg-[#0B0F19] border-slate-800 text-cyan-200 hover:border-cyan-500 text-left cursor-pointer"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                    style={{ backgroundColor: cp.swatch }}
                  />
                  <span className="text-xs font-medium truncate flex-1">{cp.label}</span>
                  <span className="text-[10px] font-mono text-cyan-400">CURVE</span>
                </button>
              ))}
              {CLASSIC_GIMMICK_PRESETS.filter((gp) =>
                gp.label.toLowerCase().includes(paletteSearch.toLowerCase())
              ).map((gp) => (
                <button
                  key={`search-gim-${gp.type}`}
                  onClick={() => {
                    setSelectedGimmickType(gp.type);
                    setActiveCategory('classic_gimmicks');
                    setToolMode('place_gimmick');
                  }}
                  className="w-full flex items-center gap-2 p-2 rounded-lg border bg-[#0B0F19] border-slate-800 text-amber-200 hover:border-amber-500 text-left cursor-pointer"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/25"
                    style={{ backgroundColor: gp.swatch }}
                  />
                  <span className="text-xs font-medium truncate flex-1">{gp.label}</span>
                  <span className="text-[10px] font-mono text-amber-400">GIMMICK</span>
                </button>
              ))}
            </div>
          ) : activeCategory === 'curved' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-cyan-300 font-semibold">
                <span className="flex items-center gap-1">
                  <Circle className="w-3.5 h-3.5" />
                  Click Canvas to Place Curve
                </span>
                <button
                  onClick={() => placeCurveAt(camX, camY)}
                  className="px-2 py-0.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded cursor-pointer"
                >
                  + At Center
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-72 overflow-y-auto pr-1">
                {CURVE_PRESETS.map((cp) => {
                  const isSel = toolMode === 'place_curve' && selectedCurvePresetKey === cp.key;
                  return (
                    <button
                      key={cp.key}
                      onClick={() => {
                        setSelectedCurvePresetKey(cp.key);
                        setToolMode('place_curve');
                      }}
                      className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border text-center transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-cyan-600/25 border-cyan-400 text-white shadow-inner'
                          : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="w-11 h-11 rounded-md bg-slate-950/70 border border-slate-800/80 flex items-center justify-center">
                        <CurvePreviewSvg piece={cp.defaults} size={38} />
                      </div>
                      <div className="w-full min-w-0">
                        <div className="text-[11px] font-semibold leading-tight line-clamp-2">
                          {cp.label}
                        </div>
                        <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                          r{cp.defaults.radius}
                          {cp.defaults.thickness > 0 ? ` · t${cp.defaults.thickness}` : ' · solid'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : activeCategory === 'classic_gimmicks' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-amber-300 font-semibold">
                <span className="flex items-center gap-1">
                  <Waves className="w-3.5 h-3.5" />
                  Click Canvas to Place Gimmick
                </span>
                <button
                  onClick={() => placeGimmickAt(camX, camY)}
                  className="px-2 py-0.5 bg-amber-600 hover:bg-amber-500 text-white rounded cursor-pointer"
                >
                  + At Center
                </button>
              </div>
              <button
                onClick={() => setToolMode('smart_water')}
                className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  toolMode === 'smart_water'
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : 'bg-sky-950/40 border-sky-500/40 text-sky-300 hover:bg-sky-900/50'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                <span>Smart Water Tool (Drag Between 2 Tiles)</span>
              </button>
              <div className="grid grid-cols-1 gap-1.5 max-h-64 overflow-y-auto pr-1">
                {CLASSIC_GIMMICK_PRESETS.map((gp) => {
                  const isSel = toolMode === 'place_gimmick' && selectedGimmickType === gp.type;
                  return (
                    <button
                      key={gp.type}
                      onClick={() => {
                        setSelectedGimmickType(gp.type);
                        setToolMode('place_gimmick');
                      }}
                      className={`p-2 rounded-lg border text-left transition-colors cursor-pointer space-y-0.5 ${
                        isSel
                          ? 'bg-amber-600/25 border-amber-400 text-white'
                          : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/25"
                          style={{ backgroundColor: gp.swatch }}
                        />
                        <span className="text-xs font-semibold truncate">{gp.label}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-snug">{gp.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-1">
              {PALETTE_ITEMS.filter((item) => item.category === activeCategory).map(
                (item, idx) => {
                  const isSelected = toolMode === 'brush' && selectedTile === item.type;
                  return (
                    <button
                      key={`${item.category}-${item.type}-${idx}`}
                      onClick={() => {
                        setSelectedTile(item.type);
                        setToolMode('brush');
                      }}
                      className={`flex items-center gap-2 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600/25 border-blue-500 text-white'
                          : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20"
                        style={{ backgroundColor: item.swatch }}
                      />
                      <span className="text-xs font-medium truncate">{item.label}</span>
                    </button>
                  );
                }
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Toolbar, Canvas, & Object Properties Inspector */}
      <div className="lg:col-span-9 flex flex-col gap-3.5">
        {/* Top Toolbar: Info + History + Selection Actions + Zoom + Actions */}
        <div className="bg-[#131B2E] border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span className="font-semibold text-white">
              {activeLevel.name} · Act {activeLevel.act}
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              {activeLevel.width}×{activeLevel.height}
            </span>
            <span className="font-mono text-cyan-300 tabular-nums">
              Curves: {(activeLevel.curvedTiles || []).length}
            </span>
            <span className="font-mono text-amber-300 tabular-nums">
              Gimmicks: {(activeLevel.gimmicks || []).length}
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              {hoverCell ? `Tile ${hoverCell.col},${hoverCell.row}` : 'OOB'}
            </span>
            {!activeLevel.grid.some((row) => row.includes(TileType.GOAL_POST)) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTile(TileType.GOAL_POST);
                  setActiveCategory('items');
                  setToolMode('brush');
                }}
                className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded hover:bg-amber-500/30 cursor-pointer"
                title="No Goal Signpost in stage — click to select Goal Signpost brush"
              >
                + Goal Post
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Undo / Redo */}
            <div className="flex items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
              <button
                onClick={handleUndo}
                disabled={!historyMeta.canUndo}
                className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800 cursor-pointer"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleRedo}
                disabled={!historyMeta.canRedo}
                className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800 cursor-pointer"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Object Copy / Paste / Duplicate / Delete */}
            <div className="flex items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
              <button
                onClick={copySelectedToClipboard}
                disabled={selectedIds.length === 0}
                className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800 cursor-pointer"
                title="Copy Selected (Ctrl+C)"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={pasteFromClipboard}
                disabled={!clipboardObjects}
                className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800 cursor-pointer"
                title="Paste (Ctrl+V)"
              >
                <Clipboard className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => duplicateSelectedObjects(32, 0)}
                disabled={selectedIds.length === 0}
                className="px-2 py-1 text-[11px] font-semibold text-cyan-300 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800 cursor-pointer"
                title="Duplicate Selected (Ctrl+D)"
              >
                Dup
              </button>
              <button
                onClick={deleteSelectedObjects}
                disabled={selectedIds.length === 0}
                className="p-1.5 text-rose-400 hover:text-rose-300 disabled:opacity-30 rounded hover:bg-slate-800 cursor-pointer"
                title="Delete Selected (Del)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Snap Toggle */}
            <button
              onClick={cycleGridSnap}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border cursor-pointer ${
                snapSize > 0
                  ? 'bg-cyan-600/20 border-cyan-500/50 text-cyan-300'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-400'
              }`}
              title="Cycle Grid Snapping (32px -> 16px -> Off)"
            >
              <Magnet className="w-3.5 h-3.5" />
              <span>{snapSize > 0 ? `Snap ${snapSize}px` : 'Snap Off'}</span>
            </button>

            {/* Zoom */}
            <div className="flex items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
              <button
                onClick={() => setCameraZoom((z) => Math.max(0.4, Number((z - 0.2).toFixed(2))))}
                className="p-1 text-slate-300 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setCameraZoom(1.0)}
                className="px-1.5 text-[11px] font-mono text-blue-300 hover:text-white cursor-pointer tabular-nums"
                title="Reset Zoom"
              >
                {Math.round(cameraZoom * 100)}%
              </button>
              <button
                onClick={() => setCameraZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))))}
                className="p-1 text-slate-300 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={() => setShowBgStudioModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/40 rounded-lg cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5 text-indigo-400" />
              <span>BG Studio</span>
            </button>

            <button
              onClick={() => setShowGrid((g) => !g)}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                showGrid
                  ? 'bg-slate-800 border-slate-600 text-white'
                  : 'bg-[#0B0F19] border-slate-800 text-slate-400'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>

            <button
              onClick={onTestPlayLevel}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Test Play</span>
            </button>
          </div>
        </div>

        {/* Camera Navigation Strip */}
        <div className="bg-[#131B2E] border border-slate-800 rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 font-semibold text-blue-300 mr-1">
              <Camera className="w-3.5 h-3.5" />
              Camera:
            </span>
            <button
              onClick={() => {
                const px = activeLevel.p1Spawn?.x ?? 4;
                const py = activeLevel.p1Spawn?.y ?? 20;
                setCamX(Math.max(200, px * TILE_SIZE + 120));
                setCamY(Math.max(160, py * TILE_SIZE - 32));
              }}
              className="px-2 py-1 bg-[#0B0F19] hover:bg-slate-800 border border-slate-700 rounded text-slate-200 cursor-pointer"
            >
              P1 Spawn
            </button>
            <button
              onClick={jumpCameraToGoal}
              className="px-2 py-1 bg-[#0B0F19] hover:bg-slate-800 border border-slate-700 rounded text-slate-200 cursor-pointer"
            >
              Goal Sign
            </button>
            <button
              onClick={() => setCamY(200)}
              className="px-2 py-1 bg-[#0B0F19] hover:bg-slate-800 border border-slate-700 rounded text-sky-300 cursor-pointer"
            >
              Top Y
            </button>
            <button
              onClick={() => setCamY(Math.max(200, activeLevel.height * TILE_SIZE - 220))}
              className="px-2 py-1 bg-[#0B0F19] hover:bg-slate-800 border border-slate-700 rounded text-amber-300 cursor-pointer"
            >
              Floor Y
            </button>
            <button
              onClick={() => setFastPan((f) => !f)}
              className={`px-2 py-1 text-[10px] font-mono font-bold rounded cursor-pointer ${
                fastPan ? 'bg-amber-500 text-slate-950' : 'bg-[#0B0F19] border border-slate-700 text-slate-400'
              }`}
            >
              {fastPan ? '3x PAN' : '1x PAN'}
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono">
            <Compass className="w-3.5 h-3.5 text-slate-400" />
            <label className="text-slate-400">X:</label>
            <input
              type="number"
              min={0}
              max={activeLevel.width - 1}
              value={Math.round(camX / TILE_SIZE)}
              onChange={(e) =>
                setCamX(
                  Math.max(
                    160,
                    Math.min(
                      activeLevel.width * TILE_SIZE - 160,
                      (Number(e.target.value) || 0) * TILE_SIZE
                    )
                  )
                )
              }
              className="w-14 px-1.5 py-0.5 bg-[#0B0F19] border border-slate-700 rounded text-white text-center"
            />
            <label className="text-slate-400">Y:</label>
            <input
              type="number"
              min={0}
              max={activeLevel.height - 1}
              value={Math.round(camY / TILE_SIZE)}
              onChange={(e) =>
                setCamY(
                  Math.max(
                    120,
                    Math.min(
                      activeLevel.height * TILE_SIZE - 120,
                      (Number(e.target.value) || 0) * TILE_SIZE
                    )
                  )
                )
              }
              className="w-14 px-1.5 py-0.5 bg-[#0B0F19] border border-slate-700 rounded text-white text-center"
            />
          </div>
        </div>

        {/* Main Interactive Level Canvas */}
        <div className="relative bg-[#090D16] border border-slate-800 rounded-xl overflow-hidden shadow-2xl">
          <canvas
            ref={canvasRef}
            width={960}
            height={520}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={handleWheelZoom}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onMouseLeave={() => {
              setHoverCell(null);
              setHoverWorld(null);
            }}
            onContextMenu={(e) => e.preventDefault()}
            className={`w-full h-auto block select-none touch-none ${
              toolMode === 'pan_camera'
                ? 'cursor-grab active:cursor-grabbing'
                : toolMode === 'select'
                ? 'cursor-default'
                : 'cursor-crosshair'
            }`}
          />

          {/* Floating Camera D-Pad Overlay */}
          <div className="absolute bottom-3 right-3 bg-slate-950/85 border border-slate-700/80 rounded-xl p-1.5 flex items-center gap-1 shadow-xl backdrop-blur-sm">
            <button
              onClick={() => setCamX((x) => Math.max(160, x - (fastPan ? 512 : 192)))}
              className="p-1.5 text-slate-200 hover:text-white bg-slate-800/90 hover:bg-blue-600 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex flex-col gap-1">
              <button
                onClick={() => setCamY((y) => Math.max(120, y - (fastPan ? 384 : 160)))}
                className="p-1.5 text-slate-200 hover:text-white bg-slate-800/90 hover:bg-blue-600 rounded-lg cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                onClick={() =>
                  setCamY((y) =>
                    Math.min(activeLevel.height * TILE_SIZE - 120, y + (fastPan ? 384 : 160))
                  )
                }
                className="p-1.5 text-slate-200 hover:text-white bg-slate-800/90 hover:bg-blue-600 rounded-lg cursor-pointer"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
            <button
              onClick={() =>
                setCamX((x) =>
                  Math.min(activeLevel.width * TILE_SIZE - 160, x + (fastPan ? 512 : 192))
                )
              }
              className="p-1.5 text-slate-200 hover:text-white bg-slate-800/90 hover:bg-blue-600 rounded-lg cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Selected Object Properties Inspector (Curved Tiles, Gimmicks, or Multi-Select) */}
        {selectedIds.length > 0 && (
          <div className="bg-[#131B2E] border border-cyan-500/40 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-cyan-500/20 text-cyan-300">
                  {selectedCurve
                    ? `Curved Terrain: ${selectedCurve.shape}`
                    : selectedGimmick
                    ? `Classic Gimmick: ${selectedGimmick.type}`
                    : `${selectedIds.length} Item${selectedIds.length === 1 ? '' : 's'} Selected`}
                </span>
                {selectedCurve && (
                  <>
                    <button
                      onClick={connectSelectedCurveToNearest}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 rounded cursor-pointer"
                      title="Snap this curve's endpoint cleanly onto the nearest curved terrain endpoint"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Connect Nearest</span>
                    </button>
                    <button
                      onClick={duplicateAndChainCurve}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-300 border border-cyan-500/40 rounded cursor-pointer"
                      title="Duplicate and attach the next curve's start handle to this curve's end handle"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Duplicate &amp; Chain</span>
                    </button>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-0.5 bg-[#0B0F19] p-0.5 rounded border border-slate-800 mr-1">
                  <button
                    onClick={() => nudgeSelectedObjects(-1, 0)}
                    className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
                    title="Move Selection Left 1 Tile"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => nudgeSelectedObjects(0, -1)}
                    className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
                    title="Move Selection Up 1 Tile"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => nudgeSelectedObjects(0, 1)}
                    className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
                    title="Move Selection Down 1 Tile"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => nudgeSelectedObjects(1, 0)}
                    className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded cursor-pointer"
                    title="Move Selection Right 1 Tile"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <button
                  onClick={() => duplicateSelectedObjects(32, 0)}
                  className="px-2.5 py-1 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded cursor-pointer"
                >
                  Duplicate
                </button>
                <button
                  onClick={deleteSelectedObjects}
                  className="px-2.5 py-1 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>

            {selectedCurve && (
              <div className="space-y-3 text-xs">
                {/* Visual Diagram + Quick Presets */}
                <div className="flex flex-col sm:flex-row gap-3 items-stretch bg-[#0B0F19] border border-slate-800 rounded-lg p-3">
                  <div className="flex flex-col items-center justify-center bg-slate-950/90 border border-slate-800 rounded-lg px-4 py-2 shrink-0">
                    <CurvePreviewSvg piece={selectedCurve} size={96} showEndpoints />
                    <div className="flex items-center gap-2 mt-1 text-[9px] font-mono text-slate-400">
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                        Start
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                        End
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-semibold text-slate-400 mb-1.5">
                        Quick Arc &amp; Transform Presets
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          onClick={() =>
                            updateSelectedCurve({ shape: 'circle', startDeg: 0, endDeg: 360 })
                          }
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                        >
                          360° Full
                        </button>
                        <button
                          onClick={() =>
                            updateSelectedCurve({
                              shape: 'semicircle',
                              startDeg: 180,
                              endDeg: 360,
                              concave: false,
                            })
                          }
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                        >
                          Top Hill 180°
                        </button>
                        <button
                          onClick={() =>
                            updateSelectedCurve({
                              shape: 'semicircle',
                              startDeg: 0,
                              endDeg: 180,
                              concave: true,
                              collisionMode: 'inner_concave',
                            })
                          }
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                        >
                          Halfpipe 180°
                        </button>
                        <button
                          onClick={() =>
                            updateSelectedCurve({
                              shape: 'quarter_circle',
                              startDeg: 0,
                              endDeg: 90,
                              concave: true,
                              collisionMode: 'inner_concave',
                            })
                          }
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                        >
                          90° Ramp
                        </button>
                        <button
                          onClick={() => {
                            const s = selectedCurve.startDeg ?? 0;
                            const e = selectedCurve.endDeg ?? 360;
                            if (Math.abs(e - s) < 359) {
                              updateSelectedCurve({ startDeg: 180 - e, endDeg: 180 - s });
                            } else {
                              updateSelectedCurve({ rotationDeg: (selectedCurve.rotationDeg + 180) % 360 });
                            }
                          }}
                          className="px-2 py-1 text-[10px] font-semibold bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-200 border border-cyan-500/40 rounded cursor-pointer"
                        >
                          Flip H
                        </button>
                        <button
                          onClick={() =>
                            updateSelectedCurve({
                              rotationDeg: (selectedCurve.rotationDeg - 45 + 360) % 360,
                            })
                          }
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                        >
                          -45°
                        </button>
                        <button
                          onClick={() =>
                            updateSelectedCurve({
                              rotationDeg: (selectedCurve.rotationDeg + 45) % 360,
                            })
                          }
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                        >
                          +45°
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Shape</label>
                        <select
                          value={selectedCurve.shape}
                          onChange={(e) =>
                            updateSelectedCurve({ shape: e.target.value as CurvedTerrainShape })
                          }
                          className="w-full px-2 py-1 bg-[#131B2E] border border-slate-700 rounded text-white"
                        >
                          <option value="circle">Circle</option>
                          <option value="semicircle">Semicircle</option>
                          <option value="quarter_circle">Quarter Circle</option>
                          <option value="arc">Custom Arc</option>
                          <option value="curved_slope">Curved Slope</option>
                          <option value="curved_wall">Curved Wall</option>
                          <option value="curved_ceiling">Curved Ceiling</option>
                          <option value="loop_360">360° Loop</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">
                          Collision Mode
                        </label>
                        <select
                          value={selectedCurve.collisionMode}
                          onChange={(e) => {
                            const nextMode = e.target.value as CurvedCollisionMode;
                            updateSelectedCurve({
                              collisionMode: nextMode,
                              concave:
                                nextMode === 'inner_concave' || nextMode === 'loop_physical'
                                  ? true
                                  : nextMode === 'one_way_top'
                                  ? false
                                  : selectedCurve.concave,
                            });
                          }}
                          className="w-full px-2 py-1 bg-[#131B2E] border border-slate-700 rounded text-white"
                        >
                          <option value="solid">Solid (Outer &amp; Band)</option>
                          <option value="inner_concave">Inner Pipe / Ramp</option>
                          <option value="one_way_top">One-Way Top Bridge</option>
                          <option value="loop_physical">360° Physical Loop</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">
                          Visual Style
                        </label>
                        <select
                          value={selectedCurve.style}
                          onChange={(e) =>
                            updateSelectedCurve({ style: e.target.value as CurvedVisualStyle })
                          }
                          className="w-full px-2 py-1 bg-[#131B2E] border border-slate-700 rounded text-white"
                        >
                          <option value="terrain">Zone Terrain</option>
                          <option value="checkered">Checkered Loop</option>
                          <option value="brick">Stone Brick</option>
                          <option value="metal">Metallic Alloy</option>
                          <option value="custom">Custom Colors</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Layer</label>
                        <select
                          value={selectedCurve.layer || 'fg'}
                          onChange={(e) =>
                            updateSelectedCurve({ layer: e.target.value as 'fg' | 'bg' })
                          }
                          className="w-full px-2 py-1 bg-[#131B2E] border border-slate-700 rounded text-white"
                        >
                          <option value="fg">Foreground (Solid)</option>
                          <option value="bg">Background (Deco)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sliders + Steppers Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 font-semibold">Radius X</span>
                      <label className="flex items-center gap-1 text-cyan-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lockCircleAspect}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setLockCircleAspect(checked);
                            if (checked) {
                              updateSelectedCurve({ radiusY: selectedCurve.radius });
                            }
                          }}
                          className="accent-cyan-400"
                        />
                        <span>Lock 1:1</span>
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={16}
                        max={320}
                        step={4}
                        value={selectedCurve.radius}
                        onChange={(e) => {
                          const v = Math.max(16, Number(e.target.value) || 64);
                          updateSelectedCurve(
                            lockCircleAspect ? { radius: v, radiusY: v } : { radius: v }
                          );
                        }}
                        className="flex-1 accent-cyan-400 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={16}
                        max={480}
                        step={4}
                        value={selectedCurve.radius}
                        onChange={(e) => {
                          const v = Math.max(16, Number(e.target.value) || 64);
                          updateSelectedCurve(
                            lockCircleAspect ? { radius: v, radiusY: v } : { radius: v }
                          );
                        }}
                        className="w-16 px-1.5 py-0.5 font-mono bg-[#131B2E] border border-slate-700 rounded text-white text-right"
                      />
                    </div>
                  </div>

                  <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 font-semibold">Radius Y (Ellipse)</span>
                      <span className="font-mono text-slate-500">
                        {selectedCurve.radiusY ?? selectedCurve.radius}px
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={16}
                        max={320}
                        step={4}
                        value={selectedCurve.radiusY ?? selectedCurve.radius}
                        onChange={(e) => {
                          const v = Math.max(16, Number(e.target.value) || selectedCurve.radius);
                          updateSelectedCurve(
                            lockCircleAspect ? { radius: v, radiusY: v } : { radiusY: v }
                          );
                        }}
                        className="flex-1 accent-cyan-400 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={16}
                        max={480}
                        step={4}
                        value={selectedCurve.radiusY ?? selectedCurve.radius}
                        onChange={(e) => {
                          const v = Math.max(16, Number(e.target.value) || selectedCurve.radius);
                          updateSelectedCurve(
                            lockCircleAspect ? { radius: v, radiusY: v } : { radiusY: v }
                          );
                        }}
                        className="w-16 px-1.5 py-0.5 font-mono bg-[#131B2E] border border-slate-700 rounded text-white text-right"
                      />
                    </div>
                  </div>

                  <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 font-semibold">Thickness (0 = Solid)</span>
                      <span className="font-mono text-slate-500">
                        {selectedCurve.thickness === 0 ? 'Filled' : `${selectedCurve.thickness}px`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={160}
                        step={4}
                        value={selectedCurve.thickness}
                        onChange={(e) =>
                          updateSelectedCurve({ thickness: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="flex-1 accent-cyan-400 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={160}
                        step={4}
                        value={selectedCurve.thickness}
                        onChange={(e) =>
                          updateSelectedCurve({ thickness: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-16 px-1.5 py-0.5 font-mono bg-[#131B2E] border border-slate-700 rounded text-white text-right"
                      />
                    </div>
                  </div>

                  <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 font-semibold">Start Angle (°)</span>
                      <span className="font-mono text-emerald-400">{selectedCurve.startDeg}°</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={-360}
                        max={360}
                        step={15}
                        value={selectedCurve.startDeg}
                        onChange={(e) =>
                          updateSelectedCurve({ startDeg: Number(e.target.value) })
                        }
                        className="flex-1 accent-emerald-400 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={-360}
                        max={360}
                        step={15}
                        value={selectedCurve.startDeg}
                        onChange={(e) =>
                          updateSelectedCurve({ startDeg: Number(e.target.value) || 0 })
                        }
                        className="w-16 px-1.5 py-0.5 font-mono bg-[#131B2E] border border-slate-700 rounded text-white text-right"
                      />
                    </div>
                  </div>

                  <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 font-semibold">End Angle (°)</span>
                      <span className="font-mono text-sky-400">{selectedCurve.endDeg}°</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={-360}
                        max={720}
                        step={15}
                        value={selectedCurve.endDeg}
                        onChange={(e) =>
                          updateSelectedCurve({ endDeg: Number(e.target.value) })
                        }
                        className="flex-1 accent-sky-400 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={-360}
                        max={720}
                        step={15}
                        value={selectedCurve.endDeg}
                        onChange={(e) =>
                          updateSelectedCurve({ endDeg: Number(e.target.value) })
                        }
                        className="w-16 px-1.5 py-0.5 font-mono bg-[#131B2E] border border-slate-700 rounded text-white text-right"
                      />
                    </div>
                  </div>

                  <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 font-semibold">Rotation (°)</span>
                      <span className="font-mono text-amber-300">{selectedCurve.rotationDeg}°</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          updateSelectedCurve({
                            rotationDeg: (selectedCurve.rotationDeg - 15 + 360) % 360,
                          })
                        }
                        className="p-1 bg-[#131B2E] border border-slate-700 rounded hover:text-white cursor-pointer"
                        title="Rotate -15°"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={345}
                        step={15}
                        value={((selectedCurve.rotationDeg % 360) + 360) % 360}
                        onChange={(e) =>
                          updateSelectedCurve({ rotationDeg: Number(e.target.value) || 0 })
                        }
                        className="flex-1 accent-amber-400 cursor-pointer"
                      />
                      <button
                        onClick={() =>
                          updateSelectedCurve({
                            rotationDeg: (selectedCurve.rotationDeg + 15) % 360,
                          })
                        }
                        className="p-1 bg-[#131B2E] border border-slate-700 rounded hover:text-white cursor-pointer"
                        title="Rotate +15°"
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Position, Concave Track, & Colors Footer */}
                <div className="flex flex-wrap items-center gap-4 bg-[#0B0F19] border border-slate-800 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[10px] text-slate-400">X:</label>
                    <input
                      type="number"
                      value={Math.round(selectedCurve.x)}
                      onChange={(e) => updateSelectedCurve({ x: Number(e.target.value) || 0 })}
                      className="w-20 px-2 py-0.5 font-mono bg-[#131B2E] border border-slate-700 rounded text-white"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="text-[10px] text-slate-400">Y:</label>
                    <input
                      type="number"
                      value={Math.round(selectedCurve.y)}
                      onChange={(e) => updateSelectedCurve({ y: Number(e.target.value) || 0 })}
                      className="w-20 px-2 py-0.5 font-mono bg-[#131B2E] border border-slate-700 rounded text-white"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                    <input
                      type="checkbox"
                      checked={selectedCurve.concave}
                      onChange={(e) => updateSelectedCurve({ concave: e.target.checked })}
                      className="accent-cyan-400"
                    />
                    <span>Concave Inner Track</span>
                  </label>
                  <div className="flex items-center gap-2 ml-auto">
                    <label className="text-[10px] text-slate-400">Fill:</label>
                    <input
                      type="color"
                      value={selectedCurve.fillColor || '#92400E'}
                      onChange={(e) => updateSelectedCurve({ fillColor: e.target.value })}
                      className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <label className="text-[10px] text-slate-400">Trim:</label>
                    <input
                      type="color"
                      value={selectedCurve.topColor || '#22C55E'}
                      onChange={(e) => updateSelectedCurve({ topColor: e.target.value })}
                      className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {selectedGimmick && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">X (px)</label>
                  <input
                    type="number"
                    value={Math.round(selectedGimmick.x)}
                    onChange={(e) => updateSelectedGimmick({ x: Number(e.target.value) || 0 })}
                    className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Y (px)</label>
                  <input
                    type="number"
                    value={Math.round(selectedGimmick.y)}
                    onChange={(e) => updateSelectedGimmick({ y: Number(e.target.value) || 0 })}
                    className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Width (px)</label>
                  <input
                    type="number"
                    min={16}
                    max={2048}
                    step={8}
                    value={selectedGimmick.width}
                    onChange={(e) =>
                      updateSelectedGimmick({
                        width: Math.max(16, Number(e.target.value) || 64),
                      })
                    }
                    className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Height (px)</label>
                  <input
                    type="number"
                    min={16}
                    max={1024}
                    step={8}
                    value={selectedGimmick.height}
                    onChange={(e) =>
                      updateSelectedGimmick({
                        height: Math.max(16, Number(e.target.value) || 48),
                      })
                    }
                    className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">Rotation (°)</label>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        updateSelectedGimmick({
                          rotationDeg: selectedGimmick.rotationDeg - 15,
                        })
                      }
                      className="p-1 bg-[#0B0F19] border border-slate-800 rounded cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      step={15}
                      value={selectedGimmick.rotationDeg}
                      onChange={(e) =>
                        updateSelectedGimmick({ rotationDeg: Number(e.target.value) || 0 })
                      }
                      className="w-full px-1.5 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white text-center"
                    />
                    <button
                      onClick={() =>
                        updateSelectedGimmick({
                          rotationDeg: selectedGimmick.rotationDeg + 15,
                        })
                      }
                      className="p-1 bg-[#0B0F19] border border-slate-800 rounded cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Contextual Gimmick Params */}
                {selectedGimmick.type === 'water_zone' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Current VX</label>
                      <input
                        type="number"
                        step={0.1}
                        value={selectedGimmick.waterCurrentVx ?? 0}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            waterCurrentVx: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Breath (sec)</label>
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={selectedGimmick.breatheTimeSec ?? 30}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            breatheTimeSec: Math.max(5, Number(e.target.value) || 30),
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Water Tint</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={selectedGimmick.waterTint || '#0284C7'}
                          onChange={(e) =>
                            updateSelectedGimmick({ waterTint: e.target.value })
                          }
                          className="w-8 h-7 rounded border border-slate-700 bg-transparent cursor-pointer shrink-0"
                        />
                        {(
                          [
                            ['#0284C7', 'Classic Blue'],
                            ['#06B6D4', 'Hydro Cyan'],
                            ['#10B981', 'Acid Emerald'],
                            ['#6366F1', 'Mystic Deep'],
                          ] as const
                        ).map(([hex, title]) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => updateSelectedGimmick({ waterTint: hex })}
                            className="w-5 h-5 rounded border border-white/30 cursor-pointer shrink-0"
                            style={{ backgroundColor: hex }}
                            title={title}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-end gap-1">
                      <button
                        type="button"
                        onClick={() => updateSelectedGimmick({ waterCurrentVx: -1.8 })}
                        className="px-2 py-1 text-[10px] font-mono bg-[#0B0F19] hover:bg-slate-800 border border-slate-800 rounded text-sky-300 cursor-pointer"
                      >
                        ← Flow
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedGimmick({ waterCurrentVx: 0 })}
                        className="px-2 py-1 text-[10px] font-mono bg-[#0B0F19] hover:bg-slate-800 border border-slate-800 rounded text-slate-300 cursor-pointer"
                      >
                        Calm
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedGimmick({ waterCurrentVx: 1.8 })}
                        className="px-2 py-1 text-[10px] font-mono bg-[#0B0F19] hover:bg-slate-800 border border-slate-800 rounded text-sky-300 cursor-pointer"
                      >
                        Flow →
                      </button>
                    </div>
                  </>
                )}

                {selectedGimmick.type === 'collapsing_ledge' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Segments</label>
                      <input
                        type="number"
                        min={3}
                        max={12}
                        value={selectedGimmick.segments ?? 6}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            segments: Math.max(3, Math.min(12, Number(e.target.value) || 6)),
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Delay (frames)</label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={selectedGimmick.collapseDelayFrames ?? 18}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            collapseDelayFrames: Math.max(0, Number(e.target.value) || 18),
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Respawn (frames)</label>
                      <input
                        type="number"
                        min={30}
                        max={600}
                        value={selectedGimmick.respawnFrames ?? 220}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            respawnFrames: Math.max(30, Number(e.target.value) || 220),
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                  </>
                )}

                {(selectedGimmick.type === 'seesaw' ||
                  selectedGimmick.type === 'bouncy_mushroom') && (
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Launch Power</label>
                    <input
                      type="number"
                      min={5}
                      max={25}
                      step={0.5}
                      value={selectedGimmick.power ?? 12}
                      onChange={(e) =>
                        updateSelectedGimmick({
                          power: parseFloat(e.target.value) || 12,
                        })
                      }
                      className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                    />
                  </div>
                )}

                {selectedGimmick.type === 'spinning_barrel' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Bob Speed</label>
                      <input
                        type="number"
                        min={0.01}
                        max={0.2}
                        step={0.01}
                        value={selectedGimmick.speed ?? 0.055}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            speed: parseFloat(e.target.value) || 0.055,
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Amplitude (px)</label>
                      <input
                        type="number"
                        min={16}
                        max={160}
                        step={8}
                        value={selectedGimmick.amplitude ?? 56}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            amplitude: Number(e.target.value) || 56,
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                  </>
                )}

                {selectedGimmick.type === 'launch_cannon' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Blast Power</label>
                      <input
                        type="number"
                        min={6}
                        max={28}
                        step={0.5}
                        value={selectedGimmick.power ?? 15}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            power: parseFloat(e.target.value) || 15,
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Sweep Min (°)</label>
                      <input
                        type="number"
                        min={-180}
                        max={180}
                        step={5}
                        value={selectedGimmick.minDeg ?? -135}
                        onChange={(e) =>
                          updateSelectedGimmick({ minDeg: Number(e.target.value) || -135 })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Sweep Max (°)</label>
                      <input
                        type="number"
                        min={-180}
                        max={180}
                        step={5}
                        value={selectedGimmick.maxDeg ?? -45}
                        onChange={(e) =>
                          updateSelectedGimmick({ maxDeg: Number(e.target.value) || -45 })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div className="flex items-center pt-3">
                      <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                        <input
                          type="checkbox"
                          checked={selectedGimmick.autoSweep !== false}
                          onChange={(e) =>
                            updateSelectedGimmick({ autoSweep: e.target.checked })
                          }
                          className="accent-amber-400"
                        />
                        <span>Auto-Sweep</span>
                      </label>
                    </div>
                  </>
                )}

                {selectedGimmick.type === 'pulley_handle' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Rail Length</label>
                      <input
                        type="number"
                        min={64}
                        max={900}
                        step={16}
                        value={selectedGimmick.length ?? 220}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            length: Math.max(64, Number(e.target.value) || 220),
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">Zip Speed</label>
                      <input
                        type="number"
                        min={2}
                        max={16}
                        step={0.5}
                        value={selectedGimmick.speed ?? 6.2}
                        onChange={(e) =>
                          updateSelectedGimmick({
                            speed: parseFloat(e.target.value) || 6.2,
                          })
                        }
                        className="w-full px-2 py-1 font-mono bg-[#0B0F19] border border-slate-800 rounded text-white"
                      />
                    </div>
                  </>
                )}

                {selectedGimmick.type === 'gravity_flip' && (
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">Gravity Mode</label>
                    <select
                      value={selectedGimmick.gravityDir ?? 0}
                      onChange={(e) =>
                        updateSelectedGimmick({
                          gravityDir: Number(e.target.value) as 1 | -1 | 0,
                        })
                      }
                      className="w-full px-2 py-1 bg-[#0B0F19] border border-slate-800 rounded text-white"
                    >
                      <option value={0}>Toggle Invert</option>
                      <option value={-1}>Force Ceiling (-1)</option>
                      <option value={1}>Restore Floor (+1)</option>
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Horizontal & Vertical Level Scrubber Bar */}
        <div className="bg-[#131B2E] border border-slate-800 rounded-xl px-4 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-400 whitespace-nowrap w-44 tabular-nums">
              X Scroll ({Math.round(camX)} / {activeLevel.width * TILE_SIZE}px)
            </span>
            <input
              type="range"
              min={300}
              max={Math.max(300, activeLevel.width * TILE_SIZE - 300)}
              value={Math.min(camX, Math.max(300, activeLevel.width * TILE_SIZE - 300))}
              onChange={(e) => setCamX(Number(e.target.value))}
              className="flex-1 accent-blue-500 cursor-pointer"
            />
            <button
              onClick={() => handleResizeLevel(activeLevel.width + 64, activeLevel.height)}
              className="px-2.5 py-1 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-md cursor-pointer"
            >
              +64 Width
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-400 whitespace-nowrap w-44 tabular-nums">
              Y Scroll ({Math.round(camY)} / {activeLevel.height * TILE_SIZE}px)
            </span>
            <input
              type="range"
              min={160}
              max={Math.max(160, activeLevel.height * TILE_SIZE - 160)}
              value={Math.min(camY, Math.max(160, activeLevel.height * TILE_SIZE - 160))}
              onChange={(e) => setCamY(Number(e.target.value))}
              className="flex-1 accent-emerald-500 cursor-pointer"
            />
            <button
              onClick={() => handleResizeLevel(activeLevel.width, activeLevel.height + 32)}
              disabled={activeLevel.height >= 255}
              className="px-2.5 py-1 text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-40 text-emerald-300 border border-emerald-500/30 rounded-md cursor-pointer"
            >
              +32 Y Height
            </button>
          </div>
        </div>
      </div>

      {/* Background Studio Modal Overlay */}
      {showBgStudioModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-6xl max-h-[92vh] overflow-y-auto">
            <BackgroundEditor
              level={activeLevel}
              activeTileset={activeTileset}
              onUpdateLevel={(upd) => commitLevelUpdate(upd)}
              onClose={() => setShowBgStudioModal(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
