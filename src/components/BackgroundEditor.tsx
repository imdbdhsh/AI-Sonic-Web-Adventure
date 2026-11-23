import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BACKGROUND_PRESETS,
  buildDefaultLayersFromLegacy,
  createLayerId,
} from '../data/backgroundPresets';
import { renderBackgroundLayers } from '../engine/backgroundRenderer';
import {
  BackgroundLayer,
  BackgroundLayerType,
  CustomBackgroundConfig,
  LevelData,
  TilesetConfig,
} from '../types/engine';
import { triggerJsonDownload } from '../utils/exportHelper';

interface BackgroundEditorProps {
  level: LevelData;
  activeTileset: TilesetConfig;
  onUpdateLevel: (updated: LevelData) => void;
  onClose?: () => void;
}

interface SavedUserBgPreset {
  id: string;
  label: string;
  config: CustomBackgroundConfig;
}

const USER_PRESETS_KEY = 'sonic_velocity_bg_presets_v1';

const LAYER_TYPE_META: Array<{
  type: BackgroundLayerType;
  label: string;
  defaultName: string;
  defaults: Partial<BackgroundLayer>;
}> = [
  {
    type: 'stars',
    label: 'Stars & Cosmos',
    defaultName: 'Twinkling Stars',
    defaults: {
      parallaxX: 0.04,
      parallaxY: 0.02,
      offsetY: 0,
      width: 480,
      height: 260,
      colorPrimary: '#FFFFFF',
      colorSecondary: '#38BDF8',
      count: 60,
    },
  },
  {
    type: 'celestial',
    label: 'Sun / Moon / Planet',
    defaultName: 'Sun / Moon Disc',
    defaults: {
      parallaxX: 0.03,
      parallaxY: 0.03,
      offsetX: 300,
      offsetY: 110,
      width: 110,
      height: 110,
      colorPrimary: '#FACC15',
      colorSecondary: '#F97316',
      count: 1,
      repeatX: false,
    },
  },
  {
    type: 'clouds',
    label: 'Clouds',
    defaultName: 'Cloud Stratus',
    defaults: {
      parallaxX: 0.12,
      parallaxY: 0.04,
      offsetY: 75,
      width: 280,
      height: 70,
      opacity: 0.55,
      scrollSpeedX: 0.25,
      colorPrimary: '#FFFFFF',
      colorSecondary: '#BAE6FD',
      count: 6,
    },
  },
  {
    type: 'mountains',
    label: 'Mountains',
    defaultName: 'Mountain Range',
    defaults: {
      parallaxX: 0.14,
      parallaxY: 0.06,
      offsetY: 165,
      width: 320,
      height: 210,
      colorPrimary: '#1E3A8A',
      colorSecondary: '#38BDF8',
      count: 4,
    },
  },
  {
    type: 'hills',
    label: 'Rolling Hills',
    defaultName: 'Rolling Hills',
    defaults: {
      parallaxX: 0.25,
      parallaxY: 0.1,
      offsetY: 235,
      width: 240,
      height: 160,
      colorPrimary: '#059669',
      colorSecondary: '#10B981',
      count: 4,
    },
  },
  {
    type: 'trees',
    label: 'Trees / Palms',
    defaultName: 'Palm Trees',
    defaults: {
      parallaxX: 0.24,
      parallaxY: 0.1,
      offsetY: 220,
      width: 240,
      height: 145,
      colorPrimary: '#78350F',
      colorSecondary: '#10B981',
      count: 4,
    },
  },
  {
    type: 'buildings',
    label: 'City / Ruins / Bulkheads',
    defaultName: 'City Skyline',
    defaults: {
      parallaxX: 0.18,
      parallaxY: 0.07,
      offsetY: 160,
      width: 260,
      height: 240,
      colorPrimary: '#0F172A',
      colorSecondary: '#FACC15',
      count: 5,
    },
  },
  {
    type: 'water',
    label: 'Water Horizon',
    defaultName: 'Ocean Reflection',
    defaults: {
      parallaxX: 0.32,
      parallaxY: 0.14,
      offsetY: 315,
      width: 320,
      height: 140,
      opacity: 0.85,
      scrollSpeedX: 0.45,
      colorPrimary: '#06B6D4',
      colorSecondary: '#0F172A',
      count: 8,
    },
  },
  {
    type: 'particles',
    label: 'Atmospheric Particles',
    defaultName: 'Floating Embers / Spores',
    defaults: {
      parallaxX: 0.2,
      parallaxY: 0.1,
      offsetY: 60,
      width: 640,
      height: 360,
      opacity: 0.85,
      scrollSpeedX: 0.3,
      colorPrimary: '#F97316',
      colorSecondary: '#FDE047',
      count: 24,
    },
  },
  {
    type: 'gradient_band',
    label: 'Atmosphere Fog / Glow Band',
    defaultName: 'Horizon Glow Band',
    defaults: {
      parallaxX: 0.02,
      parallaxY: 0.02,
      offsetY: 180,
      width: 640,
      height: 120,
      opacity: 0.45,
      colorPrimary: '#38BDF8',
      colorSecondary: 'rgba(15, 23, 42, 0)',
      count: 1,
    },
  },
  {
    type: 'custom_shape',
    label: 'Custom Geometric / Grid / Crystal',
    defaultName: 'Synthwave / Crystal Shape',
    defaults: {
      parallaxX: 0.28,
      parallaxY: 0.1,
      offsetY: 220,
      width: 48,
      height: 180,
      colorPrimary: '#EC4899',
      colorSecondary: '#1E0533',
      shapeKind: 'grid',
      count: 10,
    },
  },
  {
    type: 'custom_image',
    label: 'Custom Uploaded Image',
    defaultName: 'Custom Image Layer',
    defaults: {
      parallaxX: 0.2,
      parallaxY: 0.08,
      offsetY: 80,
      width: 320,
      height: 180,
      opacity: 1,
      repeatX: true,
    },
  },
];

function normalizeBackgroundConfig(
  raw: CustomBackgroundConfig | undefined,
  tileset: TilesetConfig
): CustomBackgroundConfig {
  const base =
    raw ||
    (tileset.decorStyle === 'deathegg'
      ? BACKGROUND_PRESETS.deathegg.config
      : tileset.decorStyle === 'cave'
      ? BACKGROUND_PRESETS.cave.config
      : tileset.decorStyle === 'chemical' || tileset.decorStyle === 'chemicalplant'
      ? BACKGROUND_PRESETS.chemicalplant.config
      : BACKGROUND_PRESETS.palms.config);

  const cloned: CustomBackgroundConfig = JSON.parse(JSON.stringify(base));
  if (!cloned.layers || cloned.layers.length === 0) {
    cloned.layers = buildDefaultLayersFromLegacy(cloned);
  }
  return cloned;
}

export const BackgroundEditor: React.FC<BackgroundEditorProps> = ({
  level,
  activeTileset,
  onUpdateLevel,
  onClose,
}) => {
  const [config, setConfig] = useState<CustomBackgroundConfig>(() =>
    normalizeBackgroundConfig(level.customBackground, activeTileset)
  );
  const [selectedLayerId, setSelectedLayerId] = useState<string>(
    () => normalizeBackgroundConfig(level.customBackground, activeTileset).layers?.[0]?.id || ''
  );
  const [newLayerType, setNewLayerType] = useState<BackgroundLayerType>('clouds');

  const [userPresets, setUserPresets] = useState<SavedUserBgPreset[]>(() => {
    try {
      const saved = localStorage.getItem(USER_PRESETS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const [simCamX, setSimCamX] = useState<number>(0);
  const [simCamY, setSimCamY] = useState<number>(0);
  const [simSpeed, setSimSpeed] = useState<number>(3.0);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // Sync config when switching level
  useEffect(() => {
    const next = normalizeBackgroundConfig(level.customBackground, activeTileset);
    setConfig(next);
    setSelectedLayerId(next.layers?.[0]?.id || '');
  }, [level.id]);

  // Persist custom user presets
  useEffect(() => {
    try {
      localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(userPresets));
    } catch {
      // ignore quota errors
    }
  }, [userPresets]);

  // Auto-scroll preview camera & live 60FPS preview loop
  const previewStateRef = useRef({ config, activeTileset, simCamX, simCamY, autoScroll, simSpeed });
  previewStateRef.current = { config, activeTileset, simCamX, simCamY, autoScroll, simSpeed };

  useEffect(() => {
    let animId = 0;
    let tick = 0;

    const renderLoop = () => {
      tick++;
      const s = previewStateRef.current;
      if (s.autoScroll) {
        setSimCamX((prev) => (prev + s.simSpeed) % 6400);
      }
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderBackgroundLayers(
            ctx,
            canvas.width,
            canvas.height,
            s.simCamX,
            s.simCamY,
            s.config,
            s.activeTileset,
            tick
          );
        }
      }
      animId = requestAnimationFrame(renderLoop);
    };

    animId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(animId);
  }, []);

  const layers = config.layers || [];
  const selectedLayer =
    layers.find((l) => l.id === selectedLayerId) || layers[0] || null;

  const updateLayer = (id: string, patch: Partial<BackgroundLayer>) => {
    setConfig((prev) => ({
      ...prev,
      layers: (prev.layers || []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const handleAddLayer = (type: BackgroundLayerType = newLayerType) => {
    const meta = LAYER_TYPE_META.find((m) => m.type === type) || LAYER_TYPE_META[0];
    const created: BackgroundLayer = {
      id: createLayerId(type),
      name: `${meta.defaultName} ${(layers.length || 0) + 1}`,
      visible: true,
      type,
      parallaxX: 0.15,
      parallaxY: 0.05,
      offsetX: 0,
      offsetY: 120,
      scale: 1,
      width: 280,
      height: 160,
      opacity: 0.9,
      rotationDeg: 0,
      tint: '',
      scrollSpeedX: 0,
      colorPrimary: '#38BDF8',
      colorSecondary: '#0F172A',
      count: 6,
      repeatX: true,
      ...meta.defaults,
    };
    setConfig((prev) => ({
      ...prev,
      layers: [...(prev.layers || []), created],
    }));
    setSelectedLayerId(created.id);
  };

  const handleDuplicateLayer = (layer: BackgroundLayer) => {
    const copy: BackgroundLayer = {
      ...JSON.parse(JSON.stringify(layer)),
      id: createLayerId(layer.type),
      name: `${layer.name} (Copy)`,
      offsetY: layer.offsetY + 12,
    };
    setConfig((prev) => {
      const list = [...(prev.layers || [])];
      const idx = list.findIndex((l) => l.id === layer.id);
      list.splice(idx + 1, 0, copy);
      return { ...prev, layers: list };
    });
    setSelectedLayerId(copy.id);
  };

  const handleRemoveLayer = (id: string) => {
    setConfig((prev) => {
      const next = (prev.layers || []).filter((l) => l.id !== id);
      if (selectedLayerId === id) {
        setSelectedLayerId(next[0]?.id || '');
      }
      return { ...prev, layers: next };
    });
  };

  const handleMoveLayer = (id: string, dir: -1 | 1) => {
    setConfig((prev) => {
      const list = [...(prev.layers || [])];
      const idx = list.findIndex((l) => l.id === id);
      if (idx === -1) return prev;
      const target = idx + dir;
      if (target < 0 || target >= list.length) return prev;
      const [item] = list.splice(idx, 1);
      list.splice(target, 0, item);
      return { ...prev, layers: list };
    });
  };

  const handleApplyToLevel = () => {
    onUpdateLevel({
      ...level,
      customBackground: JSON.parse(JSON.stringify(config)),
    });
    setSavedBanner(`Saved background (${layers.length} layers) to "${level.name}".`);
    window.setTimeout(() => setSavedBanner(null), 2600);
  };

  const handleResetToDefault = () => {
    const updated = { ...level };
    delete updated.customBackground;
    onUpdateLevel(updated);
    const fresh = normalizeBackgroundConfig(undefined, activeTileset);
    setConfig(fresh);
    setSelectedLayerId(fresh.layers?.[0]?.id || '');
  };

  const handleSaveUserPreset = () => {
    const label = presetNameInput.trim() || `${level.name} BG ${userPresets.length + 1}`;
    const item: SavedUserBgPreset = {
      id: `user_bg_${Date.now()}`,
      label,
      config: JSON.parse(JSON.stringify(config)),
    };
    setUserPresets((prev) => [item, ...prev]);
    setPresetNameInput('');
    setSavedBanner(`Saved preset "${label}".`);
    window.setTimeout(() => setSavedBanner(null), 2400);
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify(config, null, 2);
    triggerJsonDownload(
      `${level.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-background.bg.json`,
      jsonStr
    );
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed === 'object' && parsed.skyTop) {
          const normalized = normalizeBackgroundConfig(parsed as CustomBackgroundConfig, activeTileset);
          setConfig(normalized);
          setSelectedLayerId(normalized.layers?.[0]?.id || '');
          onUpdateLevel({
            ...level,
            customBackground: normalized,
          });
        }
      } catch {
        // Ignore invalid JSON
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleUploadLayerImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      if (selectedLayer && selectedLayer.type === 'custom_image') {
        updateLayer(selectedLayer.id, { imageDataUrl: dataUrl });
      } else {
        const created: BackgroundLayer = {
          id: createLayerId('custom_image'),
          name: file.name.replace(/\.[^.]+$/, '') || 'Custom Image',
          visible: true,
          type: 'custom_image',
          parallaxX: 0.22,
          parallaxY: 0.08,
          offsetX: 0,
          offsetY: 80,
          scale: 1,
          width: 320,
          height: 180,
          opacity: 1,
          rotationDeg: 0,
          tint: '',
          scrollSpeedX: 0,
          colorPrimary: '#FFFFFF',
          colorSecondary: '#0F172A',
          count: 1,
          repeatX: true,
          imageDataUrl: dataUrl,
        };
        setConfig((prev) => ({
          ...prev,
          layers: [...(prev.layers || []), created],
        }));
        setSelectedLayerId(created.id);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-5 space-y-5 text-slate-200">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-indigo-400" />
            <h2 className="text-base font-bold text-white">
              Zone Background Studio (Multi-Layer Parallax Builder)
            </h2>
            <span className="text-xs px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-medium tabular-nums">
              {layers.length} Layers
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Stack unlimited sky, star, celestial, cloud, mountain, tree, city, water, custom shape &amp; uploaded image layers for{' '}
            <span className="text-slate-200 font-semibold">{level.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportJson}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#131B2E] hover:bg-slate-800 text-blue-300 border border-blue-500/30 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .bg.json</span>
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#131B2E] hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 rounded-lg transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import .bg.json</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.bg.json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            onClick={handleApplyToLevel}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save to Stage</span>
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Done
            </button>
          )}
        </div>
      </div>

      {savedBanner && (
        <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
          {savedBanner}
        </div>
      )}

      {/* Live Multi-Layer Parallax Preview */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
            <Eye className="w-3.5 h-3.5 text-cyan-400" />
            <span>Live Real-Time Parallax Preview</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <label className="flex items-center gap-1.5 text-slate-400">
              <span>Pan Speed:</span>
              <input
                type="range"
                min={0.5}
                max={10}
                step={0.5}
                value={simSpeed}
                onChange={(e) => setSimSpeed(parseFloat(e.target.value))}
                className="w-20 accent-cyan-400 cursor-pointer"
              />
              <span className="font-mono text-cyan-300 tabular-nums w-8">
                {simSpeed.toFixed(1)}x
              </span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-400">
              <span>Cam Y:</span>
              <input
                type="range"
                min={-300}
                max={400}
                step={10}
                value={simCamY}
                onChange={(e) => setSimCamY(parseInt(e.target.value, 10))}
                className="w-20 accent-blue-400 cursor-pointer"
              />
              <span className="font-mono text-slate-300 tabular-nums w-9">
                {simCamY}
              </span>
            </label>
            <button
              onClick={() => setAutoScroll((v) => !v)}
              className="flex items-center gap-1 font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded cursor-pointer"
            >
              {autoScroll ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoScroll ? 'Pause Pan' : 'Auto Pan'}</span>
            </button>
          </div>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-black aspect-[16/7] w-full max-h-60">
          <canvas
            ref={canvasRef}
            width={760}
            height={332}
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Main 3-Column Studio Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Column 1 (3 cols): Sky Gradient & Built-in + Custom Presets */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              <span>Sky Gradient Stops</span>
            </h3>
            <div className="space-y-2 text-xs">
              {(
                [
                  ['skyTop', 'Zenith (Top)'],
                  ['skyMiddle', 'Mid-Sky'],
                  ['skyBottom', 'Horizon Base'],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">{label}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={config[field]}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={config[field]}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-20 px-1.5 py-1 text-[11px] font-mono bg-[#0B0F19] border border-slate-800 rounded text-slate-200"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
              <button
                onClick={handleResetToDefault}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-400 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default</span>
              </button>
            </div>
          </div>

          {/* Preset Switcher & User Presets */}
          <div className="bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Environment Presets</span>
            </h3>

            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Save preset name..."
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1 text-xs bg-[#0B0F19] border border-slate-800 rounded text-white"
              />
              <button
                onClick={handleSaveUserPreset}
                className="px-2.5 py-1 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer whitespace-nowrap"
              >
                Save Preset
              </button>
            </div>

            {userPresets.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                  Your Saved Presets
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                  {userPresets.map((up) => (
                    <div
                      key={up.id}
                      className="flex items-center gap-1 bg-[#0B0F19] border border-slate-800 rounded-lg p-1.5"
                    >
                      <button
                        onClick={() => {
                          const loaded = normalizeBackgroundConfig(up.config, activeTileset);
                          setConfig(loaded);
                          setSelectedLayerId(loaded.layers?.[0]?.id || '');
                        }}
                        className="flex-1 flex items-center gap-2 text-left text-xs text-slate-200 hover:text-white truncate cursor-pointer"
                      >
                        <span
                          className="w-4 h-4 rounded shrink-0 border border-white/15"
                          style={{
                            background: `linear-gradient(to bottom, ${up.config.skyTop}, ${up.config.skyBottom})`,
                          }}
                        />
                        <span className="truncate">{up.label}</span>
                      </button>
                      <button
                        onClick={() =>
                          setUserPresets((prev) => prev.filter((x) => x.id !== up.id))
                        }
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Delete preset"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
              Built-In Zone Themes
            </div>
            <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
              {Object.entries(BACKGROUND_PRESETS).map(([key, item]) => (
                <button
                  key={key}
                  onClick={() => {
                    const next = normalizeBackgroundConfig(item.config, activeTileset);
                    setConfig(next);
                    setSelectedLayerId(next.layers?.[0]?.id || '');
                  }}
                  className={`p-2 rounded-lg border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                    config.theme === item.config.theme
                      ? 'bg-blue-900/30 border-blue-500 text-white'
                      : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div
                    className="w-7 h-5 rounded shrink-0 border border-white/10"
                    style={{
                      background: `linear-gradient(to bottom, ${item.config.skyTop}, ${item.config.skyMiddle}, ${item.config.skyBottom})`,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.label}</div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {item.config.layers?.length || 0} layers
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Column 2 (4 cols): Layer Stack Manager */}
        <div className="lg:col-span-4 bg-[#131B2E] border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span>Parallax Layer Stack (Back → Front)</span>
            </h3>
            <button
              onClick={() => imageInputRef.current?.click()}
              className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 rounded-md cursor-pointer"
              title="Upload custom image as a new background layer"
            >
              <ImagePlus className="w-3 h-3" />
              <span>Upload Image</span>
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadLayerImage}
              className="hidden"
            />
          </div>

          {/* Add Layer Controls */}
          <div className="flex gap-1.5">
            <select
              value={newLayerType}
              onChange={(e) => setNewLayerType(e.target.value as BackgroundLayerType)}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
            >
              {LAYER_TYPE_META.map((m) => (
                <option key={m.type} value={m.type}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              onClick={() => handleAddLayer(newLayerType)}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Layer</span>
            </button>
          </div>

          {/* Ordered Layer List */}
          <div className="flex-1 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {layers.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-lg">
                No layers yet — add clouds, mountains, stars, or upload a custom image above.
              </div>
            )}
            {layers.map((layer, idx) => {
              const isSelected = selectedLayer?.id === layer.id;
              return (
                <div
                  key={layer.id}
                  onClick={() => setSelectedLayerId(layer.id)}
                  className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-blue-600/20 border-blue-500 text-white'
                      : 'bg-[#0B0F19] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, { visible: !layer.visible });
                      }}
                      className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
                      title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </button>
                    <span
                      className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                      style={{ backgroundColor: layer.tint || layer.colorPrimary }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{layer.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                        {layer.type} · PX {layer.parallaxX.toFixed(2)}x · α {Math.round(layer.opacity * 100)}%
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() => handleMoveLayer(layer.id, -1)}
                      disabled={idx === 0}
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      title="Move Back (Earlier in Render Order)"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleMoveLayer(layer.id, 1)}
                      disabled={idx === layers.length - 1}
                      className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      title="Move Front (Later in Render Order)"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDuplicateLayer(layer)}
                      className="p-1 text-slate-400 hover:text-cyan-300 cursor-pointer"
                      title="Duplicate Layer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleRemoveLayer(layer.id)}
                      className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Remove Layer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 3 (5 cols): Selected Layer Properties Inspector */}
        <div className="lg:col-span-5 bg-[#131B2E] border border-slate-800 rounded-xl p-4 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <h3 className="text-xs font-bold text-slate-200">
              Layer Inspector
            </h3>
            {selectedLayer && (
              <span className="text-[11px] font-mono text-blue-300">
                {selectedLayer.type}
              </span>
            )}
          </div>

          {!selectedLayer ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Select a layer from the stack to customize its parallax, position, scale, colors, rotation, and image.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {/* Identity & Type */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Layer Name</label>
                  <input
                    type="text"
                    value={selectedLayer.name}
                    onChange={(e) => updateLayer(selectedLayer.id, { name: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Element Type</label>
                  <select
                    value={selectedLayer.type}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        type: e.target.value as BackgroundLayerType,
                      })
                    }
                    className="w-full px-2.5 py-1.5 bg-[#0B0F19] border border-slate-800 rounded-lg text-white"
                  >
                    {LAYER_TYPE_META.map((m) => (
                      <option key={m.type} value={m.type}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Colors & Tint */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-[#0B0F19] p-2 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-slate-400 mb-1">Primary Color</div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selectedLayer.colorPrimary.startsWith('#') ? selectedLayer.colorPrimary : '#38BDF8'}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { colorPrimary: e.target.value })
                      }
                      className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[10px] truncate">{selectedLayer.colorPrimary}</span>
                  </div>
                </div>

                <div className="bg-[#0B0F19] p-2 rounded-lg border border-slate-800">
                  <div className="text-[10px] text-slate-400 mb-1">Secondary / Accent</div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selectedLayer.colorSecondary.startsWith('#') ? selectedLayer.colorSecondary : '#0F172A'}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { colorSecondary: e.target.value })
                      }
                      className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[10px] truncate">{selectedLayer.colorSecondary}</span>
                  </div>
                </div>

                <div className="bg-[#0B0F19] p-2 rounded-lg border border-slate-800">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                    <span>Tint Override</span>
                    {selectedLayer.tint && (
                      <button
                        onClick={() => updateLayer(selectedLayer.id, { tint: '' })}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selectedLayer.tint || '#FFFFFF'}
                      onChange={(e) => updateLayer(selectedLayer.id, { tint: e.target.value })}
                      className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[10px] truncate">
                      {selectedLayer.tint || 'None'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Parallax & Auto Scroll */}
              <div className="grid grid-cols-3 gap-2.5 bg-[#0B0F19] p-2.5 rounded-lg border border-slate-800">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Parallax X</span>
                    <span className="font-mono text-blue-300 tabular-nums">
                      {selectedLayer.parallaxX.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.01}
                    value={selectedLayer.parallaxX}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { parallaxX: parseFloat(e.target.value) })
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Parallax Y</span>
                    <span className="font-mono text-blue-300 tabular-nums">
                      {selectedLayer.parallaxY.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={selectedLayer.parallaxY}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { parallaxY: parseFloat(e.target.value) })
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Auto-Scroll X</span>
                    <span className="font-mono text-cyan-300 tabular-nums">
                      {selectedLayer.scrollSpeedX.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-3}
                    max={3}
                    step={0.05}
                    value={selectedLayer.scrollSpeedX}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { scrollSpeedX: parseFloat(e.target.value) })
                    }
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* Position, Dimensions, Scale, Opacity, Rotation */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-[#0B0F19] p-2.5 rounded-lg border border-slate-800">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Offset X</span>
                    <span className="font-mono text-slate-200 tabular-nums">{selectedLayer.offsetX}px</span>
                  </div>
                  <input
                    type="range"
                    min={-500}
                    max={700}
                    step={4}
                    value={selectedLayer.offsetX}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { offsetX: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-indigo-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Offset Y</span>
                    <span className="font-mono text-slate-200 tabular-nums">{selectedLayer.offsetY}px</span>
                  </div>
                  <input
                    type="range"
                    min={-160}
                    max={460}
                    step={4}
                    value={selectedLayer.offsetY}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { offsetY: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-indigo-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Opacity</span>
                    <span className="font-mono text-emerald-300 tabular-nums">
                      {Math.round(selectedLayer.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={selectedLayer.opacity}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { opacity: parseFloat(e.target.value) })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Scale</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {selectedLayer.scale.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={3}
                    step={0.05}
                    value={selectedLayer.scale}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { scale: parseFloat(e.target.value) })
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Width / Period</span>
                    <span className="font-mono text-slate-200 tabular-nums">{selectedLayer.width}px</span>
                  </div>
                  <input
                    type="range"
                    min={32}
                    max={800}
                    step={8}
                    value={selectedLayer.width}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { width: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Height</span>
                    <span className="font-mono text-slate-200 tabular-nums">{selectedLayer.height}px</span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={480}
                    step={8}
                    value={selectedLayer.height}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { height: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Rotation</span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {selectedLayer.rotationDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={selectedLayer.rotationDeg}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        rotationDeg: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Density / Count</span>
                    <span className="font-mono text-slate-200 tabular-nums">{selectedLayer.count}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={150}
                    step={1}
                    value={selectedLayer.count}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { count: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={selectedLayer.repeatX !== false}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { repeatX: e.target.checked })
                      }
                      className="accent-blue-500"
                    />
                    <span>Tile / Repeat X</span>
                  </label>
                </div>
              </div>

              {/* Conditional Shape Kind or Custom Image Controls */}
              {selectedLayer.type === 'custom_shape' && (
                <div className="bg-[#0B0F19] p-2.5 rounded-lg border border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-slate-400">Shape Geometry:</span>
                  <select
                    value={selectedLayer.shapeKind || 'diamond'}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        shapeKind: e.target.value as BackgroundLayer['shapeKind'],
                      })
                    }
                    className="px-2.5 py-1 bg-[#131B2E] border border-slate-700 rounded text-white"
                  >
                    <option value="grid">Perspective Synth Grid</option>
                    <option value="crystal">Cavern Stalactite Crystals</option>
                    <option value="diamond">Floating Diamonds</option>
                    <option value="circle">Repeating Orbs</option>
                    <option value="rect">Monolith Blocks</option>
                  </select>
                </div>
              )}

              {selectedLayer.type === 'custom_image' && (
                <div className="bg-[#0B0F19] p-3 rounded-lg border border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {selectedLayer.imageDataUrl ? (
                      <img
                        src={selectedLayer.imageDataUrl}
                        alt={selectedLayer.name}
                        className="w-14 h-10 object-cover rounded border border-slate-700"
                      />
                    ) : (
                      <div className="w-14 h-10 rounded border border-dashed border-slate-700 flex items-center justify-center text-[10px] text-slate-500">
                        No Image
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400 truncate">
                      {selectedLayer.imageDataUrl
                        ? 'Custom image loaded (PNG/JPG/WebP)'
                        : 'Upload a custom image file to render on this parallax plane.'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => imageInputRef.current?.click()}
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
                    >
                      {selectedLayer.imageDataUrl ? 'Replace' : 'Choose Image'}
                    </button>
                    {selectedLayer.imageDataUrl && (
                      <button
                        onClick={() => updateLayer(selectedLayer.id, { imageDataUrl: undefined })}
                        className="px-2 py-1.5 text-[11px] bg-slate-800 hover:text-rose-400 rounded cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
