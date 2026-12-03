import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Droplet,
  Eraser,
  FlipHorizontal,
  Frame,
  Paintbrush,
  PaintBucket,
  Palette,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
  Undo2,
  AlertTriangle,
} from 'lucide-react';
import { CHAOS_EMERALD_INFO, SUPER_EMERALD_INFO } from '../data/presets';
import { SpecialStageData, SpecialTileType } from '../types/engine';

interface SpecialStageEditorProps {
  specialStages: SpecialStageData[];
  activeStageNumber: number; // 1 to 7
  chaosEmeralds: boolean[];
  superEmeralds: boolean[];
  onSelectStageNumber: (n: number) => void;
  onUpdateSpecialStage: (updated: SpecialStageData) => void;
  onResetSpecialStage: (stageNumber: number) => void;
  onTestPlayStage: (stageNumber: number) => void;
}

type EditorTool = 'brush' | 'eraser' | 'fill' | 'eyedropper' | 'recolor';
type SymmetryMode = 'none' | 'h' | 'v' | '4way';

interface StageSnapshot {
  grid: number[][];
  blockColors: Record<string, string>;
}

const QUICK_BLOCK_COLORS = [
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#06B6D4',
  '#3B82F6',
  '#A855F7',
  '#F8FAFC',
];

function isWallBlockTile(tile: SpecialTileType | number | undefined): boolean {
  return (
    tile === SpecialTileType.WALL_BLUE ||
    tile === SpecialTileType.WALL_YELLOW ||
    tile === SpecialTileType.WALL_PINK
  );
}

function getDefaultWallColor(tile: SpecialTileType | number): string {
  if (tile === SpecialTileType.WALL_BLUE) return '#2563EB';
  if (tile === SpecialTileType.WALL_YELLOW) return '#EAB308';
  return '#DB2777';
}

interface PaletteItem {
  type: SpecialTileType;
  label: string;
  shortDesc: string;
  color: string;
  badge?: string;
}

const S1_EDITOR_PALETTE: PaletteItem[] = [
  {
    type: SpecialTileType.WALL_BLUE,
    label: 'Blue Gem Wall',
    shortDesc: 'Solid bouncy block',
    color: '#2563EB',
  },
  {
    type: SpecialTileType.WALL_YELLOW,
    label: 'Yellow Gem Wall',
    shortDesc: 'Solid bouncy block',
    color: '#EAB308',
  },
  {
    type: SpecialTileType.WALL_PINK,
    label: 'Pink Gem Wall',
    shortDesc: 'Solid bouncy block',
    color: '#DB2777',
  },
  {
    type: SpecialTileType.GEM_BREAKABLE,
    label: 'Breakable Crystal',
    shortDesc: 'Shatters on contact',
    color: '#38BDF8',
  },
  {
    type: SpecialTileType.BUMPER,
    label: 'Pinball Bumper',
    shortDesc: 'High-speed bounce pad',
    color: '#EF4444',
  },
  {
    type: SpecialTileType.RING,
    label: 'Golden Ring',
    shortDesc: 'Collectible bonus ring',
    color: '#FACC15',
  },
  {
    type: SpecialTileType.REVERSE_ROT,
    label: 'Reverse Rot (R)',
    shortDesc: 'Flips maze spin direction',
    color: '#10B981',
    badge: 'R',
  },
  {
    type: SpecialTileType.SPEED_UP,
    label: 'Speed Up (UP)',
    shortDesc: 'Toggles fast spin speed',
    color: '#A855F7',
    badge: 'UP',
  },
  {
    type: SpecialTileType.GOAL_EXIT,
    label: 'GOAL Trap Sphere',
    shortDesc: 'Ends Special Stage on touch',
    color: '#EA580C',
    badge: 'GOAL',
  },
  {
    type: SpecialTileType.CHAOS_EMERALD,
    label: 'Chaos / Super Emerald',
    shortDesc: 'Victory goal gem',
    color: '#22C55E',
    badge: '◆',
  },
  {
    type: SpecialTileType.PLAYER_START,
    label: 'Player Spawn',
    shortDesc: 'Single starting position',
    color: '#38BDF8',
    badge: 'P',
  },
  {
    type: SpecialTileType.EMPTY,
    label: 'Eraser (Empty)',
    shortDesc: 'Clear tile to open space',
    color: '#0F172A',
  },
];

const CANVAS_PX = 576; // 18 * 32px
const PREVIEW_PX = 240;

function drawSpecialTile(
  ctx: CanvasRenderingContext2D,
  tile: SpecialTileType,
  wx: number,
  wy: number,
  tileSize: number,
  emeraldColor: string,
  animTick: number = 0,
  customWallColor?: string
) {
  if (tile === SpecialTileType.EMPTY) return;

  const cx = wx + tileSize / 2;
  const cy = wy + tileSize / 2;

  if (
    tile === SpecialTileType.WALL_BLUE ||
    tile === SpecialTileType.WALL_YELLOW ||
    tile === SpecialTileType.WALL_PINK
  ) {
    ctx.fillStyle = customWallColor || getDefaultWallColor(tile);
    ctx.fillRect(wx + 1.5, wy + 1.5, tileSize - 3, tileSize - 3);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(wx + 3, wy + 3, tileSize - 6, 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wx + 3.5, wy + 3.5, tileSize - 7, tileSize - 7);
  } else if (tile === SpecialTileType.GEM_BREAKABLE) {
    ctx.fillStyle = Math.floor(animTick / 8) % 2 === 0 ? '#38BDF8' : '#A855F7';
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.39, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(cx - tileSize * 0.12, cy - tileSize * 0.12, tileSize * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile === SpecialTileType.BUMPER) {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(2, tileSize * 0.1);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile === SpecialTileType.GOAL_EXIT) {
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FED7AA';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.max(7, Math.round(tileSize * 0.25))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL', cx, cy + 0.5);
  } else if (tile === SpecialTileType.REVERSE_ROT) {
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#A7F3D0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.max(9, Math.round(tileSize * 0.38))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('R', cx, cy + 0.5);
  } else if (tile === SpecialTileType.SPEED_UP) {
    ctx.fillStyle = '#A855F7';
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E9D5FF';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.max(8, Math.round(tileSize * 0.31))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UP', cx, cy + 0.5);
  } else if (tile === SpecialTileType.RING) {
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(2.2, tileSize * 0.11);
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx - tileSize * 0.05, cy - tileSize * 0.05, tileSize * 0.18, Math.PI, Math.PI * 1.6);
    ctx.stroke();
  } else if (tile === SpecialTileType.CHAOS_EMERALD) {
    const r = tileSize * 0.42;
    ctx.fillStyle = emeraldColor;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy - r * 0.1);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy - r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else if (tile === SpecialTileType.PLAYER_START) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, tileSize * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.max(9, Math.round(tileSize * 0.38))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', cx, cy + 0.5);
  }
}

export const SpecialStageEditor: React.FC<SpecialStageEditorProps> = ({
  specialStages,
  activeStageNumber,
  chaosEmeralds,
  superEmeralds,
  onSelectStageNumber,
  onUpdateSpecialStage,
  onResetSpecialStage,
  onTestPlayStage,
}) => {
  const stageData =
    specialStages.find((s) => s.stageNumber === activeStageNumber) ||
    specialStages[0];

  const allChaosCollected = chaosEmeralds.every(Boolean);
  const activeEmeraldInfo = allChaosCollected
    ? SUPER_EMERALD_INFO[stageData.stageNumber - 1]
    : CHAOS_EMERALD_INFO[stageData.stageNumber - 1];

  const [tool, setTool] = useState<EditorTool>('brush');
  const [selectedBrush, setSelectedBrush] = useState<SpecialTileType>(
    SpecialTileType.WALL_BLUE
  );
  const [customBlockColor, setCustomBlockColor] = useState<string>('#22C55E');
  const [paintWithCustomColor, setPaintWithCustomColor] = useState<boolean>(false);
  const [recolorConnected, setRecolorConnected] = useState<boolean>(false);
  const [symmetry, setSymmetry] = useState<SymmetryMode>('none');
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [previewSpinning, setPreviewSpinning] = useState<boolean>(true);
  const [confirmResetStage, setConfirmResetStage] = useState<boolean>(false);

  const [undoStack, setUndoStack] = useState<StageSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<StageSnapshot[]>([]);

  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const activeStrokeToolRef = useRef<EditorTool>('brush');
  const strokeBaselineRef = useRef<StageSnapshot | null>(null);

  // Reset undo/redo & confirmation state when switching Special Stage 1..7
  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
    setConfirmResetStage(false);
  }, [activeStageNumber]);

  const rows = stageData.s1Height;
  const cols = stageData.s1Width;
  const tilePx = CANVAS_PX / Math.max(1, cols);
  const blockColorsMap = stageData.s1BlockColors || {};

  const cloneGrid = useCallback(
    (grid: number[][]) => grid.map((row) => [...row]),
    []
  );

  const cloneColors = useCallback(
    (colors?: Record<string, string>): Record<string, string> =>
      colors ? { ...colors } : {},
    []
  );

  const gridsEqual = (a: number[][], b: number[][]) => {
    if (a.length !== b.length) return false;
    for (let r = 0; r < a.length; r++) {
      for (let c = 0; c < a[r].length; c++) {
        if (a[r][c] !== b[r][c]) return false;
      }
    }
    return true;
  };

  const colorsEqual = (
    a?: Record<string, string>,
    b?: Record<string, string>
  ) => {
    const keysA = a ? Object.keys(a) : [];
    const keysB = b ? Object.keys(b) : [];
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (a![k] !== b![k]) return false;
    }
    return true;
  };

  const snapshotsEqual = (a: StageSnapshot, b: StageSnapshot) =>
    gridsEqual(a.grid, b.grid) && colorsEqual(a.blockColors, b.blockColors);

  const commitStageChange = useCallback(
    (
      nextGrid: number[][],
      nextColors: Record<string, string>,
      pushHistory: boolean = true
    ) => {
      const cleanedColors: Record<string, string> = {};
      for (const [key, val] of Object.entries(nextColors)) {
        const [rs, cs] = key.split(',');
        const r = Number(rs);
        const c = Number(cs);
        if (isWallBlockTile(nextGrid[r]?.[c])) {
          cleanedColors[key] = val;
        }
      }
      if (
        gridsEqual(nextGrid, stageData.s1Grid) &&
        colorsEqual(cleanedColors, stageData.s1BlockColors)
      ) {
        return;
      }
      if (pushHistory) {
        setUndoStack((prev) => [
          ...prev.slice(-39),
          {
            grid: cloneGrid(stageData.s1Grid),
            blockColors: cloneColors(stageData.s1BlockColors),
          },
        ]);
        setRedoStack([]);
      }
      onUpdateSpecialStage({
        ...stageData,
        s1Grid: nextGrid,
        s1BlockColors:
          Object.keys(cleanedColors).length > 0 ? cleanedColors : undefined,
      });
    },
    [stageData, cloneGrid, cloneColors, onUpdateSpecialStage]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [
      ...prev.slice(-39),
      {
        grid: cloneGrid(stageData.s1Grid),
        blockColors: cloneColors(stageData.s1BlockColors),
      },
    ]);
    onUpdateSpecialStage({
      ...stageData,
      s1Grid: previous.grid,
      s1BlockColors:
        Object.keys(previous.blockColors).length > 0
          ? previous.blockColors
          : undefined,
    });
  }, [undoStack, cloneGrid, cloneColors, stageData, onUpdateSpecialStage]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [
      ...prev.slice(-39),
      {
        grid: cloneGrid(stageData.s1Grid),
        blockColors: cloneColors(stageData.s1BlockColors),
      },
    ]);
    onUpdateSpecialStage({
      ...stageData,
      s1Grid: next.grid,
      s1BlockColors:
        Object.keys(next.blockColors).length > 0 ? next.blockColors : undefined,
    });
  }, [redoStack, cloneGrid, cloneColors, stageData, onUpdateSpecialStage]);

  const getSymmetricCoords = useCallback(
    (r: number, c: number): Array<{ r: number; c: number }> => {
      const coords = [{ r, c }];
      const mirrorR = rows - 1 - r;
      const mirrorC = cols - 1 - c;
      if (symmetry === 'h' || symmetry === '4way') {
        coords.push({ r, c: mirrorC });
      }
      if (symmetry === 'v' || symmetry === '4way') {
        coords.push({ r: mirrorR, c });
      }
      if (symmetry === '4way') {
        coords.push({ r: mirrorR, c: mirrorC });
      }
      const unique: Array<{ r: number; c: number }> = [];
      const seen = new Set<string>();
      for (const pt of coords) {
        if (pt.r >= 0 && pt.r < rows && pt.c >= 0 && pt.c < cols) {
          const key = `${pt.r},${pt.c}`;
          if (!seen.has(key)) {
            seen.add(key);
            unique.push(pt);
          }
        }
      }
      return unique;
    },
    [rows, cols, symmetry]
  );

  const paintCell = useCallback(
    (r: number, c: number, tileToPlace: SpecialTileType, isSingleStroke: boolean) => {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return;
      const nextGrid = cloneGrid(stageData.s1Grid);
      const nextColors = cloneColors(stageData.s1BlockColors);

      if (tileToPlace === SpecialTileType.PLAYER_START) {
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            if (nextGrid[y][x] === SpecialTileType.PLAYER_START) {
              nextGrid[y][x] = SpecialTileType.EMPTY;
            }
          }
        }
        nextGrid[r][c] = SpecialTileType.PLAYER_START;
        delete nextColors[`${r},${c}`];
      } else {
        const targets = getSymmetricCoords(r, c);
        for (const pt of targets) {
          nextGrid[pt.r][pt.c] = tileToPlace;
          const key = `${pt.r},${pt.c}`;
          if (isWallBlockTile(tileToPlace) && paintWithCustomColor) {
            nextColors[key] = customBlockColor;
          } else {
            delete nextColors[key];
          }
        }
      }

      if (
        !gridsEqual(nextGrid, stageData.s1Grid) ||
        !colorsEqual(nextColors, stageData.s1BlockColors)
      ) {
        if (isSingleStroke) {
          onUpdateSpecialStage({
            ...stageData,
            s1Grid: nextGrid,
            s1BlockColors:
              Object.keys(nextColors).length > 0 ? nextColors : undefined,
          });
        } else {
          commitStageChange(nextGrid, nextColors, true);
        }
      }
    },
    [
      rows,
      cols,
      cloneGrid,
      cloneColors,
      stageData,
      getSymmetricCoords,
      paintWithCustomColor,
      customBlockColor,
      onUpdateSpecialStage,
      commitStageChange,
    ]
  );

  const recolorCell = useCallback(
    (
      r: number,
      c: number,
      newColor: string,
      connected: boolean,
      isSingleStroke: boolean
    ) => {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return;
      const nextColors = cloneColors(stageData.s1BlockColors);
      let changed = false;

      if (connected) {
        const startTile = stageData.s1Grid[r]?.[c];
        if (!isWallBlockTile(startTile)) return;
        const startEffColor =
          nextColors[`${r},${c}`] || getDefaultWallColor(startTile);
        const queue: Array<[number, number]> = [[r, c]];
        const visited = new Set<string>([`${r},${c}`]);
        while (queue.length > 0) {
          const [cr, cc] = queue.shift()!;
          const cKey = `${cr},${cc}`;
          if (nextColors[cKey] !== newColor) {
            nextColors[cKey] = newColor;
            changed = true;
          }
          const neighbors: Array<[number, number]> = [
            [cr - 1, cc],
            [cr + 1, cc],
            [cr, cc - 1],
            [cr, cc + 1],
          ];
          for (const [nr, nc] of neighbors) {
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const nKey = `${nr},${nc}`;
            if (visited.has(nKey)) continue;
            const nTile = stageData.s1Grid[nr]?.[nc];
            if (!isWallBlockTile(nTile)) continue;
            const nEffColor = nextColors[nKey] || getDefaultWallColor(nTile);
            if (nTile === startTile && nEffColor === startEffColor) {
              visited.add(nKey);
              queue.push([nr, nc]);
            }
          }
        }
      } else {
        const targets = getSymmetricCoords(r, c);
        for (const pt of targets) {
          const t = stageData.s1Grid[pt.r]?.[pt.c];
          if (isWallBlockTile(t)) {
            const key = `${pt.r},${pt.c}`;
            if (nextColors[key] !== newColor) {
              nextColors[key] = newColor;
              changed = true;
            }
          }
        }
      }

      if (!changed) return;
      if (isSingleStroke) {
        onUpdateSpecialStage({
          ...stageData,
          s1BlockColors: nextColors,
        });
      } else {
        commitStageChange(cloneGrid(stageData.s1Grid), nextColors, true);
      }
    },
    [
      rows,
      cols,
      cloneGrid,
      cloneColors,
      stageData,
      getSymmetricCoords,
      onUpdateSpecialStage,
      commitStageChange,
    ]
  );

  const handleFloodFill = useCallback(
    (startR: number, startC: number, fillTile: SpecialTileType) => {
      if (fillTile === SpecialTileType.PLAYER_START) {
        paintCell(startR, startC, fillTile, false);
        return;
      }
      const sourceTile = stageData.s1Grid[startR]?.[startC];
      if (sourceTile === undefined) return;
      if (sourceTile === fillTile && !(isWallBlockTile(fillTile) && paintWithCustomColor)) {
        return;
      }

      const nextGrid = cloneGrid(stageData.s1Grid);
      const nextColors = cloneColors(stageData.s1BlockColors);
      const queue: Array<[number, number]> = [[startR, startC]];
      const visited = new Set<string>([`${startR},${startC}`]);

      while (queue.length > 0) {
        const [r, c] = queue.shift()!;
        nextGrid[r][c] = fillTile;
        const key = `${r},${c}`;
        if (isWallBlockTile(fillTile) && paintWithCustomColor) {
          nextColors[key] = customBlockColor;
        } else {
          delete nextColors[key];
        }
        const neighbors: Array<[number, number]> = [
          [r - 1, c],
          [r + 1, c],
          [r, c - 1],
          [r, c + 1],
        ];
        for (const [nr, nc] of neighbors) {
          if (
            nr >= 0 &&
            nr < rows &&
            nc >= 0 &&
            nc < cols &&
            !visited.has(`${nr},${nc}`) &&
            nextGrid[nr][nc] === sourceTile
          ) {
            visited.add(`${nr},${nc}`);
            queue.push([nr, nc]);
          }
        }
      }

      commitStageChange(nextGrid, nextColors, true);
    },
    [
      stageData.s1Grid,
      stageData.s1BlockColors,
      rows,
      cols,
      cloneGrid,
      cloneColors,
      paintWithCustomColor,
      customBlockColor,
      commitStageChange,
      paintCell,
    ]
  );

  const rotateMaze = useCallback(
    (dir: 'cw' | 'ccw') => {
      const nextGrid = Array.from({ length: rows }, () =>
        Array(cols).fill(SpecialTileType.EMPTY)
      );
      const nextColors: Record<string, string> = {};
      const oldColors = stageData.s1BlockColors || {};
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const newR = dir === 'cw' ? c : cols - 1 - c;
          const newC = dir === 'cw' ? rows - 1 - r : r;
          nextGrid[newR][newC] = stageData.s1Grid[r][c];
          const oldVal = oldColors[`${r},${c}`];
          if (oldVal) {
            nextColors[`${newR},${newC}`] = oldVal;
          }
        }
      }
      commitStageChange(nextGrid, nextColors, true);
    },
    [rows, cols, stageData.s1Grid, stageData.s1BlockColors, commitStageChange]
  );

  const applyOuterWallBorder = useCallback(() => {
    const borderTile =
      selectedBrush === SpecialTileType.WALL_BLUE ||
      selectedBrush === SpecialTileType.WALL_YELLOW ||
      selectedBrush === SpecialTileType.WALL_PINK
        ? selectedBrush
        : SpecialTileType.WALL_BLUE;
    const nextGrid = cloneGrid(stageData.s1Grid);
    const nextColors = cloneColors(stageData.s1BlockColors);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
          nextGrid[r][c] = borderTile;
          const key = `${r},${c}`;
          if (paintWithCustomColor) {
            nextColors[key] = customBlockColor;
          } else {
            delete nextColors[key];
          }
        }
      }
    }
    commitStageChange(nextGrid, nextColors, true);
  }, [
    selectedBrush,
    cloneGrid,
    cloneColors,
    stageData.s1Grid,
    stageData.s1BlockColors,
    rows,
    cols,
    paintWithCustomColor,
    customBlockColor,
    commitStageChange,
  ]);

  const clearInterior = useCallback(() => {
    const nextGrid = cloneGrid(stageData.s1Grid);
    const nextColors = cloneColors(stageData.s1BlockColors);
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        const val = nextGrid[r][c];
        if (val !== SpecialTileType.PLAYER_START && val !== SpecialTileType.CHAOS_EMERALD) {
          nextGrid[r][c] = SpecialTileType.EMPTY;
          delete nextColors[`${r},${c}`];
        }
      }
    }
    commitStageChange(nextGrid, nextColors, true);
  }, [cloneGrid, cloneColors, stageData.s1Grid, stageData.s1BlockColors, rows, cols, commitStageChange]);

  const handleResetCustomBlockColors = useCallback(() => {
    if (!stageData.s1BlockColors || Object.keys(stageData.s1BlockColors).length === 0) {
      return;
    }
    commitStageChange(cloneGrid(stageData.s1Grid), {}, true);
  }, [stageData.s1Grid, stageData.s1BlockColors, cloneGrid, commitStageChange]);

  const ensureRequiredTile = useCallback(
    (required: SpecialTileType.PLAYER_START | SpecialTileType.CHAOS_EMERALD) => {
      const nextGrid = cloneGrid(stageData.s1Grid);
      const nextColors = cloneColors(stageData.s1BlockColors);
      const targetR = required === SpecialTileType.PLAYER_START ? 2 : Math.floor(rows / 2);
      const targetC = required === SpecialTileType.PLAYER_START ? 2 : Math.floor(cols / 2);
      nextGrid[targetR][targetC] = required;
      delete nextColors[`${targetR},${targetC}`];
      commitStageChange(nextGrid, nextColors, true);
    },
    [cloneGrid, cloneColors, stageData.s1Grid, stageData.s1BlockColors, rows, cols, commitStageChange]
  );

  // Keyboard shortcuts inside Special Stage Editor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyY') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.code === 'KeyB') setTool('brush');
      else if (e.code === 'KeyE') setTool('eraser');
      else if (e.code === 'KeyF') setTool('fill');
      else if (e.code === 'KeyI') setTool('eyedropper');
      else if (e.code === 'KeyC') setTool('recolor');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Finish stroke on global pointerup
  useEffect(() => {
    const finishStroke = () => {
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      const currentSnapshot: StageSnapshot = {
        grid: stageData.s1Grid,
        blockColors: stageData.s1BlockColors || {},
      };
      if (
        strokeBaselineRef.current &&
        !snapshotsEqual(strokeBaselineRef.current, currentSnapshot)
      ) {
        setUndoStack((prev) => [...prev.slice(-39), strokeBaselineRef.current!]);
        setRedoStack([]);
      }
      strokeBaselineRef.current = null;
    };
    window.addEventListener('pointerup', finishStroke);
    window.addEventListener('pointercancel', finishStroke);
    return () => {
      window.removeEventListener('pointerup', finishStroke);
      window.removeEventListener('pointercancel', finishStroke);
    };
  }, [stageData.s1Grid, stageData.s1BlockColors]);

  // Render Main 2D Grid Canvas
  useEffect(() => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#070B14';
    ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);

    // Subtle checkerboard backing
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 === 0) {
          ctx.fillStyle = 'rgba(30, 41, 59, 0.28)';
          ctx.fillRect(c * tilePx, r * tilePx, tilePx, tilePx);
        }
        const tile = stageData.s1Grid[r]?.[c] ?? SpecialTileType.EMPTY;
        const customColor = blockColorsMap[`${r},${c}`];
        drawSpecialTile(
          ctx,
          tile as SpecialTileType,
          c * tilePx,
          r * tilePx,
          tilePx,
          activeEmeraldInfo.color,
          0,
          customColor
        );
      }
    }

    if (showGrid) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i < cols; i++) {
        const pos = Math.round(i * tilePx) + 0.5;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, CANVAS_PX);
        ctx.stroke();
      }
      for (let j = 1; j < rows; j++) {
        const pos = Math.round(j * tilePx) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(CANVAS_PX, pos);
        ctx.stroke();
      }
    }

    // Center symmetry crosshair guide when symmetry is enabled
    if (symmetry !== 'none') {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      if (symmetry === 'h' || symmetry === '4way') {
        ctx.beginPath();
        ctx.moveTo(CANVAS_PX / 2, 0);
        ctx.lineTo(CANVAS_PX / 2, CANVAS_PX);
        ctx.stroke();
      }
      if (symmetry === 'v' || symmetry === '4way') {
        ctx.beginPath();
        ctx.moveTo(0, CANVAS_PX / 2);
        ctx.lineTo(CANVAS_PX, CANVAS_PX / 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Hover highlight + symmetry mirror highlights
    if (hoverCell) {
      const targets = getSymmetricCoords(hoverCell.r, hoverCell.c);
      targets.forEach((pt, idx) => {
        ctx.strokeStyle = idx === 0 ? '#FFFFFF' : 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = idx === 0 ? 2 : 1.5;
        ctx.strokeRect(
          pt.c * tilePx + 1,
          pt.r * tilePx + 1,
          tilePx - 2,
          tilePx - 2
        );
      });
    }
  }, [
    stageData.s1Grid,
    stageData.s1BlockColors,
    blockColorsMap,
    rows,
    cols,
    tilePx,
    activeEmeraldInfo.color,
    showGrid,
    symmetry,
    hoverCell,
    getSymmetricCoords,
  ]);

  // Live Rotating 360° Maze Preview Loop
  useEffect(() => {
    let animId = 0;
    let angle = 0;
    let tick = 0;

    const renderPreview = () => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (previewSpinning) {
        angle += 0.011;
        tick++;
      }

      const hue = (tick * 0.7) % 360;
      ctx.fillStyle = `hsl(${hue}, 52%, 12%)`;
      ctx.fillRect(0, 0, PREVIEW_PX, PREVIEW_PX);

      ctx.strokeStyle = `hsla(${(hue + 60) % 360}, 68%, 50%, 0.16)`;
      ctx.lineWidth = 1;
      for (let gx = (tick % 32) - 32; gx < PREVIEW_PX + 32; gx += 32) {
        for (let gy = (tick % 32) - 32; gy < PREVIEW_PX + 32; gy += 32) {
          ctx.strokeRect(gx, gy, 16, 16);
        }
      }

      const miniTile = 10;
      const mazeW = cols * miniTile;
      const mazeH = rows * miniTile;

      ctx.save();
      ctx.translate(PREVIEW_PX / 2, PREVIEW_PX / 2);
      ctx.rotate(angle);
      ctx.translate(-mazeW / 2, -mazeH / 2);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const tile = stageData.s1Grid[r]?.[c] as SpecialTileType | undefined;
          if (tile !== undefined && tile !== SpecialTileType.EMPTY) {
            drawSpecialTile(
              ctx,
              tile,
              c * miniTile,
              r * miniTile,
              miniTile,
              activeEmeraldInfo.color,
              tick,
              blockColorsMap[`${r},${c}`]
            );
          }
        }
      }

      ctx.restore();
      animId = requestAnimationFrame(renderPreview);
    };

    animId = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(animId);
  }, [
    stageData.s1Grid,
    stageData.s1BlockColors,
    blockColorsMap,
    rows,
    cols,
    activeEmeraldInfo.color,
    previewSpinning,
  ]);

  const getCellFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const c = Math.max(0, Math.min(cols - 1, Math.floor(x / tilePx)));
    const r = Math.max(0, Math.min(rows - 1, Math.floor(y / tilePx)));
    return { r, c };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const cell = getCellFromPointer(e);
    if (!cell) return;
    setHoverCell(cell);

    const isRightClick = e.button === 2;
    const effTool: EditorTool = isRightClick ? 'eraser' : tool;

    if (effTool === 'eyedropper') {
      const picked = stageData.s1Grid[cell.r]?.[cell.c] as SpecialTileType;
      if (picked !== undefined) {
        setSelectedBrush(picked);
        if (isWallBlockTile(picked)) {
          const pickedColor =
            stageData.s1BlockColors?.[`${cell.r},${cell.c}`] ||
            getDefaultWallColor(picked);
          setCustomBlockColor(pickedColor);
        }
        setTool('brush');
      }
      return;
    }

    if (effTool === 'recolor') {
      if (recolorConnected) {
        recolorCell(cell.r, cell.c, customBlockColor, true, false);
        return;
      }
      isDrawingRef.current = true;
      activeStrokeToolRef.current = 'recolor';
      strokeBaselineRef.current = {
        grid: cloneGrid(stageData.s1Grid),
        blockColors: cloneColors(stageData.s1BlockColors),
      };
      recolorCell(cell.r, cell.c, customBlockColor, false, true);
      return;
    }

    if (effTool === 'fill') {
      handleFloodFill(cell.r, cell.c, selectedBrush);
      return;
    }

    isDrawingRef.current = true;
    activeStrokeToolRef.current = effTool;
    strokeBaselineRef.current = {
      grid: cloneGrid(stageData.s1Grid),
      blockColors: cloneColors(stageData.s1BlockColors),
    };
    const tileToPlace =
      effTool === 'eraser' ? SpecialTileType.EMPTY : selectedBrush;
    paintCell(cell.r, cell.c, tileToPlace, true);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cell = getCellFromPointer(e);
    setHoverCell(cell);
    if (!isDrawingRef.current || !cell) return;
    if (activeStrokeToolRef.current === 'recolor') {
      recolorCell(cell.r, cell.c, customBlockColor, false, true);
      return;
    }
    const tileToPlace =
      activeStrokeToolRef.current === 'eraser'
        ? SpecialTileType.EMPTY
        : selectedBrush;
    paintCell(cell.r, cell.c, tileToPlace, true);
  };

  const stats = useMemo(() => {
    let spawns = 0;
    let emeralds = 0;
    let rings = 0;
    let walls = 0;
    let bumpers = 0;
    let goals = 0;
    let crystals = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = stageData.s1Grid[r]?.[c] as SpecialTileType;
        if (t === SpecialTileType.PLAYER_START) spawns++;
        else if (t === SpecialTileType.CHAOS_EMERALD) emeralds++;
        else if (t === SpecialTileType.RING) rings++;
        else if (
          t === SpecialTileType.WALL_BLUE ||
          t === SpecialTileType.WALL_YELLOW ||
          t === SpecialTileType.WALL_PINK
        )
          walls++;
        else if (t === SpecialTileType.BUMPER) bumpers++;
        else if (t === SpecialTileType.GOAL_EXIT) goals++;
        else if (t === SpecialTileType.GEM_BREAKABLE) crystals++;
      }
    }
    return { spawns, emeralds, rings, walls, bumpers, goals, crystals };
  }, [stageData.s1Grid, rows, cols]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-4">
      {/* Header Bar: Stage 1-7 Tabs + Stage Name + Test Play / Reset */}
      <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              className="w-4 h-4 rounded-sm rotate-45 border border-white/60 shrink-0"
              style={{ backgroundColor: activeEmeraldInfo.color }}
            />
            <h1 className="text-lg font-extrabold text-white tracking-tight">
              Special Stage Editor
            </h1>
          </div>

          {/* Stage 1..7 Selector */}
          <div className="flex flex-wrap items-center gap-1 bg-[#0B0F19] p-1 rounded-lg border border-slate-800">
            {[1, 2, 3, 4, 5, 6, 7].map((num) => {
              const info = allChaosCollected
                ? SUPER_EMERALD_INFO[num - 1]
                : CHAOS_EMERALD_INFO[num - 1];
              const collected = allChaosCollected
                ? superEmeralds[num - 1]
                : chaosEmeralds[num - 1];
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => onSelectStageNumber(num)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeStageNumber === num
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rotate-45 border ${
                      collected ? 'border-white' : 'border-slate-500 opacity-50'
                    }`}
                    style={{ backgroundColor: info.color }}
                  />
                  <span>Stage {num}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stage Name + Primary Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={stageData.name}
            maxLength={32}
            onChange={(e) =>
              onUpdateSpecialStage({ ...stageData, name: e.target.value })
            }
            aria-label="Special Stage Name"
            className="px-3 py-1.5 text-xs font-semibold bg-[#0B0F19] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500 w-44"
            placeholder={`Special Stage ${activeStageNumber}`}
          />

          {confirmResetStage ? (
            <div className="flex items-center gap-1.5 bg-rose-950/80 border border-rose-500/50 rounded-lg px-2.5 py-1">
              <span className="text-[11px] font-semibold text-rose-200">
                Reset Stage {activeStageNumber}?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetSpecialStage(activeStageNumber);
                  setConfirmResetStage(false);
                  setUndoStack([]);
                  setRedoStack([]);
                }}
                className="px-2 py-0.5 text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white rounded cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetStage(false)}
                className="px-2 py-0.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmResetStage(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0F19] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>Reset Stage</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onTestPlayStage(activeStageNumber)}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Test Play Stage {activeStageNumber}</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Dock: Tools, Symmetry & Tile Palette */}
        <div className="xl:col-span-4 bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-4">
          {/* Drawing Tools */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Tools &amp; Symmetry
              </span>
              <span className="text-[11px] text-slate-500">Right-click erases</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  ['brush', 'Brush', 'B', Paintbrush],
                  ['recolor', 'Recolor', 'C', Palette],
                  ['eraser', 'Erase', 'E', Eraser],
                  ['fill', 'Fill', 'F', PaintBucket],
                  ['eyedropper', 'Pick', 'I', Droplet],
                ] as const
              ).map(([id, label, shortcut, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  className={`flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    tool === id
                      ? id === 'recolor'
                        ? 'bg-emerald-600/25 border-emerald-400 text-white'
                        : 'bg-blue-600/25 border-blue-500 text-white'
                      : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                  }`}
                  title={`${label} (${shortcut})`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate max-w-full">
                    {label} <span className="text-[9px] opacity-60">[{shortcut}]</span>
                  </span>
                </button>
              ))}
            </div>

            {/* Symmetry Modes */}
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {(
                [
                  ['none', 'Single'],
                  ['h', 'Mirror H'],
                  ['v', 'Mirror V'],
                  ['4way', '4-Way'],
                ] as const
              ).map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  onClick={() => setSymmetry(modeId)}
                  className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                    symmetry === modeId
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <FlipHorizontal className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Block Recolor (Any Color) */}
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Block Color (Any Color)
              </span>
              {Object.keys(blockColorsMap).length > 0 && (
                <button
                  type="button"
                  onClick={handleResetCustomBlockColors}
                  className="text-[10px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                >
                  Reset Colors
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 bg-[#0B0F19] border border-slate-800 rounded-lg p-2">
              <input
                type="color"
                value={customBlockColor}
                onChange={(e) => {
                  setCustomBlockColor(e.target.value.toUpperCase());
                  if (tool !== 'recolor' && !paintWithCustomColor) {
                    setTool('recolor');
                  }
                }}
                aria-label="Pick Any Block Color"
                className="w-9 h-8 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-mono font-bold text-white">
                  {customBlockColor}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {tool === 'recolor'
                    ? recolorConnected
                      ? 'Click connected blocks to recolor'
                      : 'Click or drag on blocks to recolor'
                    : paintWithCustomColor
                    ? 'Wall brushes paint with this color'
                    : 'Use Recolor [C] or enable Paint Color'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTool('recolor')}
                className={`px-2 py-1 text-[10px] font-bold rounded border cursor-pointer shrink-0 ${
                  tool === 'recolor'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Recolor
              </button>
            </div>

            {/* Quick Swatches */}
            <div className="flex items-center gap-1.5">
              {QUICK_BLOCK_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    setCustomBlockColor(hex);
                    if (tool !== 'recolor' && !paintWithCustomColor) {
                      setTool('recolor');
                    }
                  }}
                  className={`flex-1 h-5 rounded border transition-transform cursor-pointer ${
                    customBlockColor.toUpperCase() === hex.toUpperCase()
                      ? 'border-white scale-105'
                      : 'border-white/20 hover:border-white/60'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={`Select ${hex}`}
                />
              ))}
            </div>

            {/* Mode Toggles */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setPaintWithCustomColor((v) => !v)}
                className={`py-1.5 px-2 rounded-md border text-[10px] font-semibold transition-colors cursor-pointer ${
                  paintWithCustomColor
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="When ON, painting or filling with Gem Wall blocks uses your chosen custom color"
              >
                Paint New: {paintWithCustomColor ? 'Custom' : 'Default'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecolorConnected((v) => !v);
                  setTool('recolor');
                }}
                className={`py-1.5 px-2 rounded-md border text-[10px] font-semibold transition-colors cursor-pointer ${
                  recolorConnected
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#0B0F19] border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="When ON, Recolor tool fills all connected matching blocks"
              >
                Recolor: {recolorConnected ? 'Connected' : 'Single'}
              </button>
            </div>
          </div>

          {/* Tile Palette */}
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              360° Maze Tiles ({cols}×{rows})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5 max-h-[420px] overflow-y-auto pr-1">
              {S1_EDITOR_PALETTE.map((item) => {
                const isSelected =
                  selectedBrush === item.type &&
                  tool !== 'eraser' &&
                  tool !== 'recolor';
                const swatchColor =
                  item.type === SpecialTileType.CHAOS_EMERALD
                    ? activeEmeraldInfo.color
                    : item.color;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => {
                      setSelectedBrush(item.type);
                      if (
                        tool === 'eraser' ||
                        tool === 'eyedropper' ||
                        tool === 'recolor'
                      ) {
                        setTool('brush');
                      }
                    }}
                    className={`flex items-center gap-3 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/25 border-blue-500 text-white'
                        : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-md shrink-0 border border-white/25 flex items-center justify-center text-[9px] font-mono font-extrabold text-white shadow-inner"
                      style={{ backgroundColor: swatchColor }}
                    >
                      {item.badge || ''}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {item.shortDesc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center Dock: Interactive Maze Canvas + Quick Actions */}
        <div className="xl:col-span-5 bg-[#131B2E] border border-slate-800 rounded-xl p-4 flex flex-col items-center space-y-3">
          {/* Canvas Toolbar */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                className="p-1.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                className="p-1.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => rotateMaze('ccw')}
                className="p-1.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                title="Rotate Maze 90° Counter-Clockwise"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => rotateMaze('cw')}
                className="p-1.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                title="Rotate Maze 90° Clockwise"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={applyOuterWallBorder}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg cursor-pointer"
                title="Fill Outer Ring with Solid Gem Walls"
              >
                <Frame className="w-3.5 h-3.5 text-blue-400" />
                <span>Wall Border</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                  showGrid
                    ? 'bg-blue-600/20 border-blue-500/60 text-blue-200'
                    : 'bg-[#0B0F19] border-slate-800 text-slate-400'
                }`}
              >
                Grid
              </button>
              <button
                type="button"
                onClick={clearInterior}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#0B0F19] hover:bg-rose-950/60 text-rose-300 border border-slate-800 hover:border-rose-500/40 rounded-lg cursor-pointer"
                title="Clear interior tiles (preserves outer walls, Spawn & Emerald)"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <canvas
            ref={editorCanvasRef}
            width={CANVAS_PX}
            height={CANVAS_PX}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerLeave={() => setHoverCell(null)}
            onContextMenu={(e) => e.preventDefault()}
            className="w-full max-w-[540px] aspect-square rounded-lg border-2 border-slate-700 cursor-crosshair touch-none select-none shadow-2xl"
          />

          <div className="w-full flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
            <span>
              {hoverCell
                ? `Col ${hoverCell.c}, Row ${hoverCell.r}`
                : 'Click & drag to paint • Right-click to erase'}
            </span>
            <span>{activeEmeraldInfo.name}</span>
          </div>
        </div>

        {/* Right Dock: Live Rotating 360° Preview & Stage Validation */}
        <div className="xl:col-span-3 space-y-4">
          {/* Live Rotating Preview */}
          <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-sky-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Live 360° Spin Preview
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSpinning((s) => !s)}
                className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-md cursor-pointer"
              >
                {previewSpinning ? (
                  <>
                    <Pause className="w-3 h-3" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span>Spin</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex justify-center">
              <canvas
                ref={previewCanvasRef}
                width={PREVIEW_PX}
                height={PREVIEW_PX}
                className="w-full max-w-[240px] aspect-square rounded-xl border border-slate-700 shadow-inner"
              />
            </div>
            <p className="text-[11px] text-slate-400 text-center">
              Shows how Stage {activeStageNumber} spins during real Sonic 1 Special Stage runs.
            </p>
          </div>

          {/* Stage Validation & Tile Telemetry */}
          <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Stage Checklist &amp; Stats
            </h2>

            <div className="space-y-2 text-xs">
              <div
                className={`flex items-center justify-between p-2.5 rounded-lg border ${
                  stats.spawns === 1
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {stats.spawns === 1 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>Player Spawn: {stats.spawns}</span>
                </div>
                {stats.spawns === 0 && (
                  <button
                    type="button"
                    onClick={() => ensureRequiredTile(SpecialTileType.PLAYER_START)}
                    className="px-2 py-0.5 text-[11px] font-bold bg-amber-500 text-slate-950 rounded cursor-pointer"
                  >
                    Add
                  </button>
                )}
              </div>

              <div
                className={`flex items-center justify-between p-2.5 rounded-lg border ${
                  stats.emeralds >= 1
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {stats.emeralds >= 1 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>Emerald Goal: {stats.emeralds}</span>
                </div>
                {stats.emeralds === 0 && (
                  <button
                    type="button"
                    onClick={() => ensureRequiredTile(SpecialTileType.CHAOS_EMERALD)}
                    className="px-2 py-0.5 text-[11px] font-bold bg-amber-500 text-slate-950 rounded cursor-pointer"
                  >
                    Add
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono">
              <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 flex justify-between">
                <span className="text-slate-400">Walls</span>
                <span className="text-blue-300 font-bold">{stats.walls}</span>
              </div>
              <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 flex justify-between">
                <span className="text-slate-400">Rings</span>
                <span className="text-yellow-300 font-bold">{stats.rings}</span>
              </div>
              <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 flex justify-between">
                <span className="text-slate-400">Crystals</span>
                <span className="text-sky-300 font-bold">{stats.crystals}</span>
              </div>
              <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 flex justify-between">
                <span className="text-slate-400">Bumpers</span>
                <span className="text-rose-300 font-bold">{stats.bumpers}</span>
              </div>
              <div className="bg-[#0B0F19] border border-slate-800 rounded-lg p-2 flex justify-between col-span-2">
                <span className="text-slate-400">GOAL Exit Hazards</span>
                <span className="text-orange-300 font-bold">{stats.goals}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
