import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Download, RotateCcw, Settings, Sparkles, Upload, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { SfxPatchKey, soundFX } from './audio/soundEngine';
import { AudioStudio } from './components/AudioStudio';
import { BackgroundEditor } from './components/BackgroundEditor';
import { GameStage } from './components/GameStage';
import { LevelEditor } from './components/LevelEditor';
import { MultiplayerGuide } from './components/MultiplayerGuide';
import { SpecialStageEditor } from './components/SpecialStageEditor';
import { SpecialStageStudio } from './components/SpecialStageStudio';
import { TilesetStudio } from './components/TilesetStudio';
import {
  DEFAULT_LEVELS,
  DEFAULT_SPECIAL_STAGES,
  DEFAULT_TILESETS,
  orderCampaignLevels,
} from './data/presets';
import { invalidateTilesetCache } from './engine/renderer';
import {
  CharacterId,
  CustomStagePackage,
  LevelCheckpointSession,
  LevelData,
  MultiplayerMode,
  SfxPatch,
  SpecialStageData,
  SplitOrientation,
  TilesetConfig,
  VisualQuality,
} from './types/engine';
import { triggerJsonDownload } from './utils/exportHelper';

type ActiveWorkspaceTab =
  | 'play'
  | 'play-game'
  | 'editor'
  | 'special-editor'
  | 'bg-editor'
  | 'special'
  | 'audio'
  | 'tilesets'
  | 'multiplayer';

const STORAGE_KEYS = {
  LEVELS: 'sonic_velocity_levels_v20',
  TILESETS: 'sonic_velocity_tilesets_v17',
  SPECIAL_STAGES: 'sonic_velocity_special_stages_v11',
  EMERALDS: 'sonic_velocity_emeralds_v11',
  SUPER_EMERALDS: 'sonic_velocity_super_emeralds_v11',
  CAMPAIGN_EMERALDS: 'sonic_velocity_campaign_emeralds_v11',
  CAMPAIGN_SUPER_EMERALDS: 'sonic_velocity_campaign_super_emeralds_v11',
  CAMPAIGN_LEVEL_ID: 'sonic_velocity_campaign_level_v11',
  LIVES: 'sonic_velocity_lives_v15',
  CAMPAIGN_LIVES: 'sonic_velocity_campaign_lives_v15',
  TARGET_FPS: 'sonic_velocity_target_fps_v1',
  PARTICLES_ENABLED: 'sonic_velocity_particles_enabled_v1',
  GAME_SPEED: 'sonic_velocity_game_speed_v1',
  VISUAL_QUALITY: 'sonic_velocity_visual_quality_v1',
  CAMERA_LOOKAHEAD: 'sonic_velocity_camera_lookahead_v1',
  CRISP_PIXELS: 'sonic_velocity_crisp_pixels_v1',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('play-game');
  // Tracks whether the player entered a Special Stage from "Play Game" (No-Cheats Mode) vs "Play Zone"
  const [specialStageFromCampaign, setSpecialStageFromCampaign] =
    useState<boolean>(true);
  const [specialStageReturnTab, setSpecialStageReturnTab] =
    useState<'play' | 'play-game' | 'special-editor'>('play-game');

  const [tilesets, setTilesets] = useState<TilesetConfig[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TILESETS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(parsed.map((t: TilesetConfig) => t.id));
          const missingDefaults = DEFAULT_TILESETS.filter(
            (def) => !existingIds.has(def.id)
          );
          const updated = parsed.map((ts: TilesetConfig) => {
            if (ts.id === 'chemical-plant-zone' || ts.id === 'mystic-caverns') {
              return DEFAULT_TILESETS.find((d) => d.id === ts.id) || ts;
            }
            return ts;
          });
          return [...updated, ...missingDefaults];
        }
      }
    } catch {
      // Fallback to default tilesets
    }
    return DEFAULT_TILESETS;
  });

  const [levels, setLevels] = useState<LevelData[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LEVELS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const updated = parsed.map((lvl: LevelData) => {
            if (
              lvl.id === 'mystic-caverns-act-1' ||
              lvl.id === 'mystic-caverns-act-2' ||
              lvl.id === 'broken-test-01' ||
              lvl.id === 'chemical-plant-act-1' ||
              lvl.id === 'chemical-plant-act-2'
            ) {
              const def = DEFAULT_LEVELS.find((d) => d.id === lvl.id);
              if (def) return def;
            }
            if (lvl.id === 'mystic-caverns-act-2' && !lvl.name.includes('(Broken)')) {
              return { ...lvl, name: `${lvl.name} (Broken)` };
            }
            return lvl;
          });
          return orderCampaignLevels(updated);
        }
      }
    } catch {
      // Fallback to default levels
    }
    return orderCampaignLevels(DEFAULT_LEVELS);
  });

  const [specialStages, setSpecialStages] = useState<SpecialStageData[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SPECIAL_STAGES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 7) return parsed;
      }
    } catch {
      // Fallback to default 7 special stages
    }
    return DEFAULT_SPECIAL_STAGES;
  });

  // Sandbox ("Play Zone") Emeralds (Cheats allowed)
  const [chaosEmeralds, setChaosEmeralds] = useState<boolean[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.EMERALDS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 7) return parsed;
      }
    } catch {
      // Fallback
    }
    return [false, false, false, false, false, false, false];
  });

  const [superEmeralds, setSuperEmeralds] = useState<boolean[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SUPER_EMERALDS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 7) return parsed;
      }
    } catch {
      // Fallback
    }
    return [false, false, false, false, false, false, false];
  });

  // Legitimate Campaign ("Play Game") Emeralds & Level Progression (NO CHEATS ALLOWED!)
  const [campaignEmeralds, setCampaignEmeralds] = useState<boolean[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CAMPAIGN_EMERALDS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 7) return parsed;
      }
    } catch {
      // Fallback
    }
    return [false, false, false, false, false, false, false];
  });

  const [campaignSuperEmeralds, setCampaignSuperEmeralds] = useState<boolean[]>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.CAMPAIGN_SUPER_EMERALDS);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length === 7) return parsed;
        }
      } catch {
        // Fallback
      }
      return [false, false, false, false, false, false, false];
    }
  );

  const [campaignLevelId, setCampaignLevelId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CAMPAIGN_LEVEL_ID);
      if (saved === 'mystic-caverns-act-2') {
        return 'chemical-plant-act-1';
      }
      if (
        saved &&
        saved !== 'broken-test-01' &&
        saved !== 'mystic-caverns-act-2' &&
        DEFAULT_LEVELS.some((l) => l.id === saved)
      ) {
        return saved;
      }
    } catch {
      // Fallback
    }
    return DEFAULT_LEVELS[0].id;
  });

  // Player Lives (Start with 3; +1 per 100 rings or 1-UP monitor; 0 lives = Game Over -> restart game with 0 Chaos Emeralds)
  const [lives, setLives] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEYS.LIVES));
      if (!Number.isNaN(saved) && saved >= 1) return saved;
    } catch {
      // Fallback
    }
    return 3;
  });

  const [campaignLives, setCampaignLives] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEYS.CAMPAIGN_LIVES));
      if (!Number.isNaN(saved) && saved >= 1) return saved;
    } catch {
      // Fallback
    }
    return 3;
  });

  // Per-level Checkpoint & Collected Giant Rings Session State
  const [checkpointSessions, setCheckpointSessions] = useState<
    Record<string, LevelCheckpointSession>
  >({});
  const [campaignCheckpointSessions, setCampaignCheckpointSessions] = useState<
    Record<string, LevelCheckpointSession>
  >({});

  const [activeLevelId, setActiveLevelId] = useState<string>(levels[0].id);
  const [activeTilesetId, setActiveTilesetId] = useState<string>(tilesets[0].id);
  const [activeSpecialStageNum, setActiveSpecialStageNum] = useState<number>(1);

  const [p1Character, setP1Character] = useState<CharacterId>('sonic');
  const [p2Character, setP2Character] = useState<CharacterId>('tails');
  const [multiplayerMode, setMultiplayerMode] = useState<MultiplayerMode>(() => {
    try {
      const saved = localStorage.getItem('sonic_multiplayer_mode');
      if (saved) return saved as MultiplayerMode;
    } catch {}
    return 'single'; // Default to single character ("no Tails") as requested
  });
  const [splitOrientation, setSplitOrientation] =
    useState<SplitOrientation>('horizontal');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => soundFX.isSfxEnabled());
  const [sfxVolume, setSfxVolume] = useState<number>(() => soundFX.getSfxVolume());
  const [targetFps, setTargetFps] = useState<30 | 60>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEYS.TARGET_FPS));
      return saved === 30 ? 30 : 60;
    } catch {
      return 60;
    }
  });
  const [particlesEnabled, setParticlesEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PARTICLES_ENABLED);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [gameSpeed, setGameSpeed] = useState<1 | 1.2>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEYS.GAME_SPEED));
      return saved === 1.2 ? 1.2 : 1;
    } catch {
      return 1;
    }
  });
  const [visualQuality, setVisualQuality] = useState<VisualQuality>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VISUAL_QUALITY);
      if (saved === 'low' || saved === 'normal' || saved === 'high' || saved === 'fancy') {
        return saved;
      }
    } catch {
      // Fallback
    }
    return 'normal';
  });
  const [cameraLookAhead, setCameraLookAhead] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CAMERA_LOOKAHEAD);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [crispPixels, setCrispPixels] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CRISP_PIXELS);
      return saved === null ? false : saved === 'true';
    } catch {
      return false;
    }
  });
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [confirmResetAll, setConfirmResetAll] = useState<boolean>(false);
  const [confirmUndoEditorChanges, setConfirmUndoEditorChanges] = useState<boolean>(false);
  const [resetEpoch, setResetEpoch] = useState<number>(0);
  const [editorResetEpoch, setEditorResetEpoch] = useState<number>(0);
  const [isGameFullscreen, setIsGameFullscreen] = useState<boolean>(false);
  const [packageNotice, setPackageNotice] = useState<string | null>(null);
  const [exportModalData, setExportModalData] = useState<{
    filename: string;
    jsonText: string;
    stageName: string;
  } | null>(null);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  useEffect(() => {
    if (!showSettingsModal) {
      setConfirmResetAll(false);
      setConfirmUndoEditorChanges(false);
    }
  }, [showSettingsModal]);

  const handleChangeTargetFps = useCallback((fps: 30 | 60) => {
    setTargetFps(fps);
    try {
      localStorage.setItem(STORAGE_KEYS.TARGET_FPS, String(fps));
    } catch {
      // Ignore
    }
  }, []);

  const handleChangeGameSpeed = useCallback((spd: 1 | 1.2) => {
    setGameSpeed(spd);
    try {
      localStorage.setItem(STORAGE_KEYS.GAME_SPEED, String(spd));
    } catch {
      // Ignore
    }
  }, []);

  const handleChangeVisualQuality = useCallback((quality: VisualQuality) => {
    setVisualQuality(quality);
    try {
      localStorage.setItem(STORAGE_KEYS.VISUAL_QUALITY, quality);
    } catch {
      // Ignore
    }
  }, []);

  const handleToggleCameraLookAhead = useCallback(() => {
    setCameraLookAhead((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.CAMERA_LOOKAHEAD, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleToggleCrispPixels = useCallback(() => {
    setCrispPixels((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.CRISP_PIXELS, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleToggleParticles = useCallback(() => {
    setParticlesEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.PARTICLES_ENABLED, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleToggleSfx = useCallback(() => {
    setSfxEnabled((prev) => {
      const next = !prev;
      soundFX.setSfxEnabled(next);
      return next;
    });
  }, []);

  const handleChangeSfxVolume = useCallback((vol: number) => {
    setSfxVolume(vol);
    soundFX.setSfxVolume(vol);
  }, []);

  const enterGameFullscreen = useCallback(async () => {
    setIsGameFullscreen(true);
    const rootEl = document.documentElement;
    if (rootEl && typeof rootEl.requestFullscreen === 'function' && !document.fullscreenElement) {
      try {
        await rootEl.requestFullscreen();
      } catch {
        // CSS fixed fullscreen fallback stays active in restricted iframes
      }
    }
  }, []);

  const exitGameFullscreen = useCallback(async () => {
    setIsGameFullscreen(false);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore browser fullscreen exit errors
      }
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      if (!active && document.fullscreenEnabled) {
        setIsGameFullscreen((prev) => (prev ? false : prev));
      } else if (active) {
        setIsGameFullscreen(true);
      }
    };
    const onEscKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isGameFullscreen && !document.fullscreenElement) {
        setIsGameFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onEscKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onEscKey);
    };
  }, [isGameFullscreen]);

  // Exit fullscreen automatically if user navigates away from gameplay tabs
  useEffect(() => {
    if (
      isGameFullscreen &&
      activeTab !== 'play' &&
      activeTab !== 'play-game' &&
      activeTab !== 'special'
    ) {
      exitGameFullscreen();
    }
  }, [activeTab, isGameFullscreen, exitGameFullscreen]);

  // Persist custom levels, tilesets, special stages, and emeralds
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEYS.TILESETS, JSON.stringify(tilesets));
      } catch {
        // Ignore quota errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [tilesets]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEYS.LEVELS, JSON.stringify(levels));
      } catch {
        // Ignore quota errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [levels]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.SPECIAL_STAGES,
        JSON.stringify(specialStages)
      );
    } catch {
      // Ignore quota errors
    }
  }, [specialStages]);

  useEffect(() => {
    try {
      localStorage.setItem('sonic_multiplayer_mode', multiplayerMode);
    } catch {
      // Ignore quota errors
    }
  }, [multiplayerMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.EMERALDS, JSON.stringify(chaosEmeralds));
    } catch {
      // Ignore quota errors
    }
  }, [chaosEmeralds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.SUPER_EMERALDS,
        JSON.stringify(superEmeralds)
      );
    } catch {
      // Ignore quota errors
    }
  }, [superEmeralds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CAMPAIGN_EMERALDS,
        JSON.stringify(campaignEmeralds)
      );
    } catch {
      // Ignore quota errors
    }
  }, [campaignEmeralds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CAMPAIGN_SUPER_EMERALDS,
        JSON.stringify(campaignSuperEmeralds)
      );
    } catch {
      // Ignore quota errors
    }
  }, [campaignSuperEmeralds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CAMPAIGN_LEVEL_ID, campaignLevelId);
    } catch {
      // Ignore quota errors
    }
  }, [campaignLevelId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LIVES, String(lives));
    } catch {
      // Ignore quota errors
    }
  }, [lives]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CAMPAIGN_LIVES, String(campaignLives));
    } catch {
      // Ignore quota errors
    }
  }, [campaignLives]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundFX.setMuted(next);
  };

  const handleUpdateLevel = (updated: LevelData) => {
    setLevels((prev) =>
      orderCampaignLevels(
        prev.map((l) => (l.id === updated.id ? updated : l))
      )
    );
  };

  const handleCreateLevel = (newLevel: LevelData) => {
    setLevels((prev) => orderCampaignLevels([...prev, newLevel]));
  };

  const handleDeleteLevel = (id: string) => {
    // Death Egg Zone is always the final zone and cannot be deleted
    if (id === 'death-egg-zone') return;
    setLevels((prev) => {
      const filtered = orderCampaignLevels(
        prev.filter((l) => l.id !== id)
      );
      if (activeLevelId === id && filtered.length > 0) {
        setActiveLevelId(filtered[0].id);
      }
      return filtered;
    });
  };

  const handleUpdateTileset = (updated: TilesetConfig) => {
    setTilesets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  };

  const handleCreateTileset = (newTs: TilesetConfig) => {
    setTilesets((prev) => [...prev, newTs]);
  };

  const handleDeleteTileset = (id: string) => {
    setTilesets((prev) => {
      const filtered = prev.filter((t) => t.id !== id);
      if (activeTilesetId === id && filtered.length > 0) {
        setActiveTilesetId(filtered[0].id);
      }
      return filtered;
    });
  };

  const handleExportStagePackage = useCallback(
    (levelId?: string) => {
      const targetLevel =
        levels.find((l) => l.id === (levelId || activeLevelId)) || levels[0];
      const targetTileset =
        tilesets.find((t) => t.id === targetLevel.tilesetId) || tilesets[0];

      const stagePackage: CustomStagePackage = {
        packageFormat: 'sonic_velocity_custom_stage_v1',
        exportedAt: new Date().toISOString(),
        level: {
          ...targetLevel,
          customBackground: targetLevel.customBackground,
        },
        activeTileset: targetTileset,
        tilesets,
        audio: {
          sfxPatches: soundFX.getPatches(),
        },
        customBackground: targetLevel.customBackground,
      };

      const safeSlug = targetLevel.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const filename = `${safeSlug || targetLevel.id}-act-${targetLevel.act}.stage.json`;
      const jsonText = JSON.stringify(stagePackage, null, 2);

      // 1. Trigger reliable browser file download (with delayed URL revocation & clipboard backup)
      triggerJsonDownload(filename, jsonText);

      // 2. Also open interactive Export/Import JSON Modal so user can Copy/Download/Paste even in sandboxed iframes
      setCopiedJson(false);
      setExportModalData({
        filename,
        jsonText,
        stageName: `${targetLevel.name} (Act ${targetLevel.act})`,
      });

      setPackageNotice(
        `Exported "${targetLevel.name} (Act ${targetLevel.act})" package with edited textures & custom sounds.`
      );
    },
    [levels, activeLevelId, tilesets]
  );

  const handleImportStagePackage = useCallback(
    (rawJsonText: string) => {
      try {
        const parsed = JSON.parse(rawJsonText);
        if (!parsed || typeof parsed !== 'object') return;

        // 1. Restore all edited textures & custom tilesets
        const incomingTilesetList: TilesetConfig[] = [];
        if (Array.isArray(parsed.tilesets)) {
          for (const ts of parsed.tilesets) {
            if (ts && typeof ts === 'object' && ts.id && ts.palette) {
              incomingTilesetList.push(ts as TilesetConfig);
            }
          }
        }
        if (
          parsed.activeTileset &&
          typeof parsed.activeTileset === 'object' &&
          parsed.activeTileset.id &&
          parsed.activeTileset.palette
        ) {
          const activeTs = parsed.activeTileset as TilesetConfig;
          const existingIdx = incomingTilesetList.findIndex(
            (t) => t.id === activeTs.id
          );
          if (existingIdx !== -1) {
            incomingTilesetList[existingIdx] = activeTs;
          } else {
            incomingTilesetList.push(activeTs);
          }
        }

        if (incomingTilesetList.length > 0) {
          setTilesets((prev) => {
            const merged = [...prev];
            for (const inc of incomingTilesetList) {
              const idx = merged.findIndex((t) => t.id === inc.id);
              if (idx !== -1) {
                merged[idx] = inc;
              } else {
                merged.push(inc);
              }
            }
            return merged;
          });
          invalidateTilesetCache();
        }

        // 2. Restore all edited SFX patches
        let restoredAudio = false;
        const incomingSfx = parsed.audio?.sfxPatches || parsed.sfxPatches;

        if (incomingSfx && typeof incomingSfx === 'object') {
          soundFX.setAllPatches(incomingSfx as Record<SfxPatchKey, SfxPatch>);
          restoredAudio = true;
        }

        // 3. Import custom stage layout
        const rawLevel = (
          parsed.level && Array.isArray(parsed.level.grid)
            ? parsed.level
            : Array.isArray(parsed.grid)
            ? parsed
            : null
        ) as LevelData | null;

        if (
          rawLevel &&
          Array.isArray(rawLevel.grid) &&
          rawLevel.width &&
          rawLevel.height
        ) {
          const isBuiltInId = DEFAULT_LEVELS.some((d) => d.id === rawLevel.id);
          const importedId =
            !rawLevel.id || isBuiltInId
              ? `custom-stage-${Date.now().toString().slice(-5)}`
              : rawLevel.id;

          const customBackground =
            (parsed.level && parsed.level.customBackground) ||
            parsed.customBackground ||
            rawLevel.customBackground;

          const importedLevel: LevelData = {
            ...rawLevel,
            id: importedId,
            name: rawLevel.name || 'Imported Custom Zone',
            act: Math.max(1, Number(rawLevel.act) || 1),
            author: rawLevel.author || 'Custom Stage Creator',
            curvedTiles: Array.isArray(rawLevel.curvedTiles) ? rawLevel.curvedTiles : [],
            gimmicks: Array.isArray(rawLevel.gimmicks) ? rawLevel.gimmicks : [],
            customBackground: customBackground || undefined,
          };

          setLevels((prev) => {
            const existingIdx = prev.findIndex((l) => l.id === importedLevel.id);
            if (existingIdx !== -1) {
              const updated = [...prev];
              updated[existingIdx] = importedLevel;
              return orderCampaignLevels(updated);
            }
            return orderCampaignLevels([...prev, importedLevel]);
          });

          setActiveLevelId(importedLevel.id);
          if (importedLevel.tilesetId) {
            setActiveTilesetId(importedLevel.tilesetId);
          }

          soundFX.playRing();

          const extras: string[] = [];
          if (incomingTilesetList.length > 0) {
            extras.push('edited textures');
          }
          if (restoredAudio) {
            extras.push('edited SFX sounds');
          }
          if (customBackground) {
            extras.push('custom background');
          }
          if (importedLevel.curvedTiles && importedLevel.curvedTiles.length > 0) {
            extras.push(`${importedLevel.curvedTiles.length} curved tiles`);
          }
          if (importedLevel.gimmicks && importedLevel.gimmicks.length > 0) {
            extras.push(`${importedLevel.gimmicks.length} gimmicks`);
          }
          setPackageNotice(
            `Imported stage "${importedLevel.name} (Act ${importedLevel.act})"${
              extras.length > 0 ? ` including ${extras.join(', ')}!` : '!'
            }`
          );
        } else if (incomingTilesetList.length > 0 || restoredAudio) {
          soundFX.playRing();
          setPackageNotice('Imported edited textures and custom sound patches!');
        }
      } catch {
        setPackageNotice('Could not import stage file: invalid JSON format.');
      }
    },
    []
  );

  const handleUpdateSpecialStage = useCallback((updated: SpecialStageData) => {
    setSpecialStages((prev) =>
      prev.map((s) => (s.stageNumber === updated.stageNumber ? updated : s))
    );
  }, []);

  const handleResetSpecialStage = useCallback((stageNumber: number) => {
    const def = DEFAULT_SPECIAL_STAGES.find((s) => s.stageNumber === stageNumber);
    if (!def) return;
    setSpecialStages((prev) =>
      prev.map((s) =>
        s.stageNumber === stageNumber
          ? {
              ...def,
              s1Grid: def.s1Grid.map((r) => [...r]),
              s1BlockColors: undefined,
              s3Grid: def.s3Grid.map((r) => [...r]),
            }
          : s
      )
    );
  }, []);

  const handleTestPlaySpecialStage = useCallback((stageNumber: number) => {
    setSpecialStageFromCampaign(false);
    setSpecialStageReturnTab('special-editor');
    setActiveSpecialStageNum(stageNumber);
    setActiveTab('special');
  }, []);

  const handleEarnEmerald = useCallback(
    (stageIndex: number) => {
      if (specialStageFromCampaign) {
        setCampaignEmeralds((prevChaos) => {
          if (!prevChaos.every(Boolean)) {
            const nextChaos = [...prevChaos];
            nextChaos[stageIndex] = true;
            return nextChaos;
          } else {
            setCampaignSuperEmeralds((prevSuper) => {
              const nextSuper = [...prevSuper];
              nextSuper[stageIndex] = true;
              return nextSuper;
            });
            return prevChaos;
          }
        });
      } else {
        setChaosEmeralds((prevChaos) => {
          if (!prevChaos.every(Boolean)) {
            const nextChaos = [...prevChaos];
            nextChaos[stageIndex] = true;
            return nextChaos;
          } else {
            setSuperEmeralds((prevSuper) => {
              const nextSuper = [...prevSuper];
              nextSuper[stageIndex] = true;
              return nextSuper;
            });
            return prevChaos;
          }
        });
      }
    },
    [specialStageFromCampaign]
  );

  const handleToggleAllEmeralds = () => {
    const allChaos = chaosEmeralds.every(Boolean);
    const allSuper = superEmeralds.every(Boolean);
    if (!allChaos) {
      setChaosEmeralds([true, true, true, true, true, true, true]);
    } else if (!allSuper) {
      setSuperEmeralds([true, true, true, true, true, true, true]);
    } else {
      setChaosEmeralds([false, false, false, false, false, false, false]);
      setSuperEmeralds([false, false, false, false, false, false, false]);
    }
  };

  const handleResetCampaign = useCallback(() => {
    setCampaignLives(3);
    setCampaignEmeralds([false, false, false, false, false, false, false]);
    setCampaignSuperEmeralds([false, false, false, false, false, false, false]);
    setCampaignCheckpointSessions({});
    setCampaignLevelId(levels[0].id);
  }, [levels]);

  const handlePlayZoneGameOver = useCallback(() => {
    setLives(3);
    setChaosEmeralds([false, false, false, false, false, false, false]);
    setSuperEmeralds([false, false, false, false, false, false, false]);
    setCheckpointSessions({});
    setActiveLevelId(levels[0].id);
  }, [levels]);

  const handleUndoAllEditorChangesAndRestoreDefaultLevels = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.LEVELS);
      localStorage.removeItem(STORAGE_KEYS.SPECIAL_STAGES);
    } catch {
      // Ignore storage access errors
    }

    const defaultLevelsOrdered = orderCampaignLevels(
      DEFAULT_LEVELS.map((l) => ({
        ...l,
        grid: l.grid.map((r) => [...r]),
        bgGrid: l.bgGrid ? l.bgGrid.map((r) => [...r]) : undefined,
        curvedTiles: l.curvedTiles
          ? JSON.parse(JSON.stringify(l.curvedTiles))
          : [],
        gimmicks: l.gimmicks ? JSON.parse(JSON.stringify(l.gimmicks)) : [],
        p1Spawn: { ...l.p1Spawn },
        p2Spawn: { ...l.p2Spawn },
      }))
    );

    setLevels(defaultLevelsOrdered);
    setSpecialStages(
      DEFAULT_SPECIAL_STAGES.map((s) => ({
        ...s,
        s1Grid: s.s1Grid.map((r) => [...r]),
        s1BlockColors: undefined,
        s3Grid: s.s3Grid.map((r) => [...r]),
      }))
    );
    setTilesets((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      const missingDefaults = DEFAULT_TILESETS.filter(
        (d) => !existingIds.has(d.id)
      );
      return missingDefaults.length > 0 ? [...prev, ...missingDefaults] : prev;
    });
    setActiveLevelId((prev) =>
      defaultLevelsOrdered.some((l) => l.id === prev)
        ? prev
        : defaultLevelsOrdered[0].id
    );
    setCampaignLevelId((prev) =>
      defaultLevelsOrdered.some((l) => l.id === prev)
        ? prev
        : defaultLevelsOrdered[0].id
    );
    setCheckpointSessions({});
    setCampaignCheckpointSessions({});
    setConfirmUndoEditorChanges(false);
    setShowSettingsModal(false);
    setEditorResetEpoch((e) => e + 1);
    setPackageNotice(
      'All Level & Special Stage Editor changes have been undone and all deleted default levels have been restored.'
    );
  }, []);

  const handleResetAllProgressAndChanges = useCallback(() => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sonic_')) {
          keysToRemove.push(key);
        }
      }
      for (const k of Object.values(STORAGE_KEYS)) {
        if (!keysToRemove.includes(k)) keysToRemove.push(k);
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors
    }

    const defaultLevelsOrdered = orderCampaignLevels(DEFAULT_LEVELS);
    setTilesets(DEFAULT_TILESETS);
    setLevels(defaultLevelsOrdered);
    setSpecialStages(
      DEFAULT_SPECIAL_STAGES.map((s) => ({
        ...s,
        s1Grid: s.s1Grid.map((r) => [...r]),
        s3Grid: s.s3Grid.map((r) => [...r]),
      }))
    );
    setChaosEmeralds([false, false, false, false, false, false, false]);
    setSuperEmeralds([false, false, false, false, false, false, false]);
    setCampaignEmeralds([false, false, false, false, false, false, false]);
    setCampaignSuperEmeralds([false, false, false, false, false, false, false]);
    setCampaignLevelId(defaultLevelsOrdered[0].id);
    setActiveLevelId(defaultLevelsOrdered[0].id);
    setActiveTilesetId(DEFAULT_TILESETS[0].id);
    setActiveSpecialStageNum(1);
    setLives(3);
    setCampaignLives(3);
    setCheckpointSessions({});
    setCampaignCheckpointSessions({});
    setP1Character('sonic');
    setP2Character('tails');
    setMultiplayerMode('single');
    setSplitOrientation('horizontal');
    setTargetFps(60);
    setParticlesEnabled(true);
    setGameSpeed(1);
    setVisualQuality('normal');
    setCameraLookAhead(true);
    setCrispPixels(false);
    setIsMuted(false);
    setSfxEnabled(true);
    setSfxVolume(0.85);

    soundFX.resetPatches();
    soundFX.setMuted(false);
    soundFX.setSfxEnabled(true);
    soundFX.setSfxVolume(0.85);
    invalidateTilesetCache();

    setSpecialStageFromCampaign(true);
    setSpecialStageReturnTab('play-game');
    setActiveTab('play-game');
    setConfirmResetAll(false);
    setConfirmUndoEditorChanges(false);
    setShowSettingsModal(false);
    setResetEpoch((e) => e + 1);
    setEditorResetEpoch((e) => e + 1);
    setPackageNotice(
      'All progress, custom levels, special stages, tilesets, background presets, sounds, and options have been reset to defaults.'
    );
  }, []);

  const handleSaveCheckpointSession = useCallback(
    (session: LevelCheckpointSession) => {
      setCheckpointSessions((prev) => ({
        ...prev,
        [session.levelId]: session,
      }));
    },
    []
  );

  const handleClearCheckpointSession = useCallback((levelId: string) => {
    setCheckpointSessions((prev) => {
      const next = { ...prev };
      delete next[levelId];
      return next;
    });
  }, []);

  const handleSaveCampaignCheckpointSession = useCallback(
    (session: LevelCheckpointSession) => {
      setCampaignCheckpointSessions((prev) => ({
        ...prev,
        [session.levelId]: session,
      }));
    },
    []
  );

  const handleClearCampaignCheckpointSession = useCallback((levelId: string) => {
    setCampaignCheckpointSessions((prev) => {
      const next = { ...prev };
      delete next[levelId];
      return next;
    });
  }, []);

  const handleWarpToNextSpecialStage = useCallback(() => {
    setSpecialStageFromCampaign(false);
    setSpecialStageReturnTab('play');
    const allChaos = chaosEmeralds.every(Boolean);
    const targetList = allChaos ? superEmeralds : chaosEmeralds;
    const nextUncollectedIdx = targetList.findIndex((owned) => !owned);
    const targetStageNum =
      nextUncollectedIdx !== -1 ? nextUncollectedIdx + 1 : activeSpecialStageNum;
    setActiveSpecialStageNum(targetStageNum);
    setActiveTab('special');
  }, [chaosEmeralds, superEmeralds, activeSpecialStageNum]);

  const handleWarpToCampaignSpecialStage = useCallback(() => {
    setSpecialStageFromCampaign(true);
    setSpecialStageReturnTab('play-game');
    const allChaos = campaignEmeralds.every(Boolean);
    const targetList = allChaos ? campaignSuperEmeralds : campaignEmeralds;
    const nextUncollectedIdx = targetList.findIndex((owned) => !owned);
    const targetStageNum =
      nextUncollectedIdx !== -1 ? nextUncollectedIdx + 1 : 1;
    setActiveSpecialStageNum(targetStageNum);
    setActiveTab('special');
  }, [campaignEmeralds, campaignSuperEmeralds]);

  const handleReturnFromSpecialStage = useCallback(() => {
    if (specialStageReturnTab === 'special-editor') {
      setSpecialStageFromCampaign(false);
      setActiveTab('special-editor');
    } else if (specialStageFromCampaign) {
      setActiveTab('play-game');
    } else {
      setActiveTab('play');
    }
  }, [specialStageFromCampaign, specialStageReturnTab]);

  const isNoCheatView =
    activeTab === 'play-game' ||
    (activeTab === 'special' && specialStageFromCampaign);
  const displayedChaosEmeralds = isNoCheatView
    ? campaignEmeralds
    : chaosEmeralds;
  const displayedSuperEmeralds = isNoCheatView
    ? campaignSuperEmeralds
    : superEmeralds;
  const allChaosCollected = displayedChaosEmeralds.every(Boolean);
  const allSuperCollected = displayedSuperEmeralds.every(Boolean);

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F19] text-[#F8FAFC]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-800/90 bg-[#0B0F19]/95 sticky top-0 z-30">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#play-game"
          onClick={(e) => {
            e.preventDefault();
            setSpecialStageFromCampaign(true);
            setActiveTab('play-game');
          }}
          className="text-lg font-extrabold tracking-tight text-white font-display whitespace-nowrap"
        >
          Sonic: Web Adventure
        </a>

        {/* Zone 2: Clean text navigation links */}
        <nav className="flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            onClick={() => {
              setSpecialStageFromCampaign(false);
              setActiveTab('play');
            }}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'play'
                ? 'text-white underline underline-offset-8 decoration-blue-500 decoration-2'
                : 'hover:text-white'
            }`}
          >
            Play Zone
          </button>
          <button
            onClick={() => {
              setSpecialStageFromCampaign(true);
              setActiveTab('play-game');
            }}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'play-game'
                ? 'text-emerald-300 underline underline-offset-8 decoration-emerald-400 decoration-2 font-bold'
                : 'hover:text-emerald-300'
            }`}
          >
            Play Game
          </button>
          <button
            onClick={() => {
              setSpecialStageFromCampaign(false);
              setActiveTab('editor');
            }}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'editor'
                ? 'text-white underline underline-offset-8 decoration-blue-500 decoration-2'
                : 'hover:text-white'
            }`}
          >
            Level Editor
          </button>
          <button
            onClick={() => {
              setSpecialStageFromCampaign(false);
              setActiveTab('special-editor');
            }}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'special-editor'
                ? 'text-white underline underline-offset-8 decoration-blue-500 decoration-2'
                : 'hover:text-white'
            }`}
          >
            Special Stage Editor
          </button>
          <button
            onClick={() => {
              setSpecialStageFromCampaign(false);
              setActiveTab(activeTab === 'audio' ? 'tilesets' : 'audio');
            }}
            className={`transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'audio' ||
              activeTab === 'tilesets' ||
              activeTab === 'multiplayer'
                ? 'text-white underline underline-offset-8 decoration-blue-500 decoration-2'
                : 'hover:text-white'
            }`}
          >
            Audio & Tilesets
          </button>
        </nav>

        {/* Zone 3: Primary actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => {
              setConfirmResetAll(false);
              setShowSettingsModal(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#131B2E] border border-slate-700/80 rounded-lg hover:text-white hover:border-blue-500/60 transition-colors whitespace-nowrap cursor-pointer"
            title="Game Options (Visual Quality, FPS, Speed, Audio, Reset)"
          >
            <Settings className="w-3.5 h-3.5 text-blue-400" />
            <span>Options</span>
          </button>

          <button
            onClick={handleToggleMute}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-[#131B2E] border border-slate-800 rounded-lg hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            title={
              isMuted ? 'Unmute 16-Bit Synth Audio' : 'Mute 16-Bit Synth Audio'
            }
          >
            {isMuted ? (
              <>
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                <span>Audio Off</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>16-Bit Audio</span>
              </>
            )}
          </button>

          <button
            onClick={() => {
              setSpecialStageFromCampaign(false);
              setActiveTab('audio');
            }}
            className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'audio'
                ? 'bg-emerald-600 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            }`}
          >
            SFX Sound Studio
          </button>
        </div>
      </header>

      {/* Secondary Studio Mode Switcher */}
      <div className="bg-[#0F1523] border-b border-slate-800/70 px-6 py-2 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-400 font-medium">Workspaces:</span>
          {(
            [
              ['play', 'Play Zone'],
              ['play-game', 'Play Game (No Cheats)'],
              ['editor', 'Level Editor'],
              ['special-editor', 'Special Stage Editor'],
              ['bg-editor', 'Background Studio'],
              ['audio', 'SFX Sound Editor'],
              ['tilesets', 'Custom Tileset Studio'],
              ['multiplayer', '2P Split-Screen Setup'],
            ] as const
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              onClick={() => {
                setSpecialStageFromCampaign(tabId === 'play-game');
                setActiveTab(tabId);
              }}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                activeTab === tabId
                  ? tabId === 'play-game'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-slate-400">
          <span>
            Lives:{' '}
            <strong className="text-rose-400 font-mono">
              ×{isNoCheatView ? campaignLives : lives}
            </strong>
          </span>
          <span>·</span>
          <span>
            Chaos Emeralds:{' '}
            <strong className="text-emerald-400 font-mono">
              {displayedChaosEmeralds.filter(Boolean).length}/7
            </strong>
          </span>
          {allChaosCollected && (
            <span>
              · Super Emeralds:{' '}
              <strong className="text-sky-400 font-mono">
                {displayedSuperEmeralds.filter(Boolean).length}/7
              </strong>
            </span>
          )}
          {isNoCheatView ? (
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
              No-Cheats Active
            </span>
          ) : (
            <button
              onClick={handleToggleAllEmeralds}
              className="text-amber-400 hover:text-amber-300 font-semibold underline underline-offset-4 cursor-pointer"
            >
              {!allChaosCollected
                ? 'Unlock 7 Chaos Emeralds (Super Mode)'
                : !allSuperCollected
                ? 'Unlock 7 Super Emeralds (Hyper Mode)'
                : 'Reset All Emeralds'}
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace Container */}
      {packageNotice && (
        <div className="bg-emerald-950/90 border-b border-emerald-500/40 px-6 py-2 flex items-center justify-between gap-4 text-xs text-emerald-200">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{packageNotice}</span>
          </div>
          <button
            onClick={() => setPackageNotice(null)}
            className="p-1 text-emerald-300 hover:text-white rounded cursor-pointer"
            title="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Interactive Stage Package Export / Copy / Paste Import Modal */}
      {exportModalData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#131B2E] border border-slate-700 rounded-xl max-w-2xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Stage Package Export &amp; Import ({exportModalData.stageName})
                </h2>
                <p className="text-xs text-slate-400">
                  Includes stage layout, all edited tile textures, and custom SFX sound patches.
                </p>
              </div>
              <button
                onClick={() => setExportModalData(null)}
                className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`data:application/json;charset=utf-8,${encodeURIComponent(
                  exportModalData.jsonText
                )}`}
                download={exportModalData.filename}
                onClick={() =>
                  triggerJsonDownload(
                    exportModalData.filename,
                    exportModalData.jsonText
                  )
                }
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download {exportModalData.filename}
              </a>

              <button
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(exportModalData.jsonText);
                  }
                  setCopiedJson(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedJson ? 'Copied JSON to Clipboard!' : 'Copy JSON to Clipboard'}
              </button>

              <button
                onClick={() => {
                  handleImportStagePackage(exportModalData.jsonText);
                  setExportModalData(null);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON Below
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Stage Package JSON (Copy to save/share, or paste another Stage JSON here &amp; click &ldquo;Import JSON Below&rdquo;):
              </label>
              <textarea
                value={exportModalData.jsonText}
                onChange={(e) =>
                  setExportModalData({
                    ...exportModalData,
                    jsonText: e.target.value,
                  })
                }
                rows={10}
                spellCheck={false}
                className="w-full p-3 text-[11px] font-mono bg-[#090D16] border border-slate-800 rounded-lg text-emerald-300 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>
      )}
      <main className="flex-1">
        {activeTab === 'play' && (
          <GameStage
            key={`play-${resetEpoch}-${editorResetEpoch}`}
            levels={levels}
            activeLevelId={activeLevelId}
            tilesets={tilesets}
            p1Character={p1Character}
            p2Character={p2Character}
            multiplayerMode={multiplayerMode}
            splitOrientation={splitOrientation}
            chaosEmeralds={chaosEmeralds}
            superEmeralds={superEmeralds}
            lives={lives}
            onChangeLives={setLives}
            onGameOver={handlePlayZoneGameOver}
            checkpointSession={checkpointSessions[activeLevelId] || null}
            noCheatsMode={false}
            onSaveCheckpointSession={handleSaveCheckpointSession}
            onClearCheckpointSession={handleClearCheckpointSession}
            onSelectLevel={setActiveLevelId}
            onChangeP1Character={setP1Character}
            onChangeP2Character={setP2Character}
            onChangeMultiplayerMode={setMultiplayerMode}
            onChangeSplitOrientation={setSplitOrientation}
            onOpenEditor={() => setActiveTab('editor')}
            onEnterSpecialStage={handleWarpToNextSpecialStage}
            onExportStagePackage={handleExportStagePackage}
            onImportStagePackage={handleImportStagePackage}
            isFullscreen={isGameFullscreen}
            onEnterFullscreen={enterGameFullscreen}
            onExitFullscreen={exitGameFullscreen}
            targetFps={targetFps}
            particlesEnabled={particlesEnabled}
            sfxEnabled={sfxEnabled}
            gameSpeed={gameSpeed}
            visualQuality={visualQuality}
            cameraLookAhead={cameraLookAhead}
            crispPixels={crispPixels}
            onChangeTargetFps={handleChangeTargetFps}
            onToggleParticles={handleToggleParticles}
            onToggleSfx={handleToggleSfx}
            onChangeGameSpeed={handleChangeGameSpeed}
            onChangeVisualQuality={handleChangeVisualQuality}
            onOpenSettings={() => {
              setConfirmResetAll(false);
              setShowSettingsModal(true);
            }}
          />
        )}

        {activeTab === 'play-game' && (
          <GameStage
            key={`campaign-${resetEpoch}-${editorResetEpoch}`}
            levels={levels}
            activeLevelId={campaignLevelId}
            tilesets={tilesets}
            p1Character={p1Character}
            p2Character={p2Character}
            multiplayerMode={multiplayerMode}
            splitOrientation={splitOrientation}
            chaosEmeralds={campaignEmeralds}
            superEmeralds={campaignSuperEmeralds}
            lives={campaignLives}
            onChangeLives={setCampaignLives}
            onGameOver={handleResetCampaign}
            checkpointSession={
              campaignCheckpointSessions[campaignLevelId] || null
            }
            noCheatsMode={true}
            onResetCampaign={handleResetCampaign}
            onSaveCheckpointSession={handleSaveCampaignCheckpointSession}
            onClearCheckpointSession={handleClearCampaignCheckpointSession}
            onSelectLevel={setCampaignLevelId}
            onChangeP1Character={setP1Character}
            onChangeP2Character={setP2Character}
            onChangeMultiplayerMode={setMultiplayerMode}
            onChangeSplitOrientation={setSplitOrientation}
            onOpenEditor={() => {}}
            onEnterSpecialStage={handleWarpToCampaignSpecialStage}
            isFullscreen={isGameFullscreen}
            onEnterFullscreen={enterGameFullscreen}
            onExitFullscreen={exitGameFullscreen}
            targetFps={targetFps}
            particlesEnabled={particlesEnabled}
            sfxEnabled={sfxEnabled}
            gameSpeed={gameSpeed}
            visualQuality={visualQuality}
            cameraLookAhead={cameraLookAhead}
            crispPixels={crispPixels}
            onChangeTargetFps={handleChangeTargetFps}
            onToggleParticles={handleToggleParticles}
            onToggleSfx={handleToggleSfx}
            onChangeGameSpeed={handleChangeGameSpeed}
            onChangeVisualQuality={handleChangeVisualQuality}
            onOpenSettings={() => {
              setConfirmResetAll(false);
              setShowSettingsModal(true);
            }}
          />
        )}

        {activeTab === 'editor' && (
          <LevelEditor
            key={`editor-${resetEpoch}-${editorResetEpoch}`}
            levels={levels}
            activeLevelId={activeLevelId}
            tilesets={tilesets}
            onSelectLevel={setActiveLevelId}
            onUpdateLevel={handleUpdateLevel}
            onCreateLevel={handleCreateLevel}
            onDeleteLevel={handleDeleteLevel}
            onUndoAllEditorChanges={handleUndoAllEditorChangesAndRestoreDefaultLevels}
            onTestPlayLevel={() => setActiveTab('play')}
            onExportStagePackage={handleExportStagePackage}
            onImportStagePackage={handleImportStagePackage}
          />
        )}

        {activeTab === 'special-editor' && (
          <SpecialStageEditor
            key={`special-ed-${resetEpoch}-${editorResetEpoch}`}
            specialStages={specialStages}
            activeStageNumber={activeSpecialStageNum}
            chaosEmeralds={chaosEmeralds}
            superEmeralds={superEmeralds}
            onSelectStageNumber={setActiveSpecialStageNum}
            onUpdateSpecialStage={handleUpdateSpecialStage}
            onResetSpecialStage={handleResetSpecialStage}
            onTestPlayStage={handleTestPlaySpecialStage}
          />
        )}

        {activeTab === 'special' && (
          <SpecialStageStudio
            key={`special-play-${resetEpoch}-${editorResetEpoch}`}
            specialStages={specialStages}
            activeStageNumber={activeSpecialStageNum}
            chaosEmeralds={
              specialStageFromCampaign ? campaignEmeralds : chaosEmeralds
            }
            superEmeralds={
              specialStageFromCampaign ? campaignSuperEmeralds : superEmeralds
            }
            activeCharacter={p1Character}
            noCheatsMode={specialStageFromCampaign}
            returnLabel={
              specialStageReturnTab === 'special-editor'
                ? 'Return to Special Stage Editor'
                : 'Return to Checkpoint'
            }
            onSelectStageNumber={setActiveSpecialStageNum}
            onEarnEmerald={handleEarnEmerald}
            onToggleAllEmeralds={handleToggleAllEmeralds}
            onReturnToZone={handleReturnFromSpecialStage}
            onOpenSpecialEditor={() => {
              setSpecialStageFromCampaign(false);
              setActiveTab('special-editor');
            }}
            isFullscreen={isGameFullscreen}
            onEnterFullscreen={enterGameFullscreen}
            onExitFullscreen={exitGameFullscreen}
            targetFps={targetFps}
            sfxEnabled={sfxEnabled}
            gameSpeed={gameSpeed}
            visualQuality={visualQuality}
            crispPixels={crispPixels}
            onChangeGameSpeed={handleChangeGameSpeed}
            onOpenSettings={() => {
              setConfirmResetAll(false);
              setShowSettingsModal(true);
            }}
          />
        )}


        {activeTab === 'bg-editor' && (
          <div className="p-4 sm:p-6 max-w-5xl mx-auto">
            <BackgroundEditor
              level={levels.find((l) => l.id === activeLevelId) || levels[0]}
              activeTileset={
                tilesets.find(
                  (t) =>
                    t.id ===
                    (levels.find((l) => l.id === activeLevelId) || levels[0])
                      .tilesetId
                ) || tilesets[0]
              }
              onUpdateLevel={handleUpdateLevel}
              onClose={() => setActiveTab('editor')}
            />
          </div>
        )}

        {activeTab === 'audio' && <AudioStudio />}

        {activeTab === 'tilesets' && (
          <TilesetStudio
            tilesets={tilesets}
            activeTilesetId={activeTilesetId}
            onSelectTileset={setActiveTilesetId}
            onUpdateTileset={handleUpdateTileset}
            onCreateTileset={handleCreateTileset}
            onDeleteTileset={handleDeleteTileset}
          />
        )}

        {activeTab === 'multiplayer' && (
          <MultiplayerGuide
            p1Character={p1Character}
            p2Character={p2Character}
            multiplayerMode={multiplayerMode}
            splitOrientation={splitOrientation}
            onChangeP1Character={setP1Character}
            onChangeP2Character={setP2Character}
            onChangeMultiplayerMode={setMultiplayerMode}
            onChangeSplitOrientation={setSplitOrientation}
            onLaunchGame={() => setActiveTab('play')}
          />
        )}
      </main>

      {/* Game Options Modal */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setConfirmResetAll(false);
            setShowSettingsModal(false);
          }}
        >
          <div
            className="bg-[#131B2E] border border-slate-700 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-blue-400" />
                <h2 className="text-base font-bold text-white">Game Options</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmResetAll(false);
                  setShowSettingsModal(false);
                }}
                className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg cursor-pointer"
                aria-label="Close Options"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Visual Quality: Low, Normal, High, Fancy */}
              <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Visual Quality</div>
                    <div className="text-[11px] text-slate-400">
                      {visualQuality === 'low'
                        ? 'Low: Fast flat sky, simplified water, no background decorations'
                        : visualQuality === 'normal'
                        ? 'Normal: Classic layered scenery, water ripples & HUD styling'
                        : visualQuality === 'high'
                        ? 'High: Atmospheric horizon glow, water caustics & ground shadows'
                        : 'Fancy: Sunbeams, high-speed motion trails, glow & subtle vignette'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-lg border border-slate-700">
                  {(['low', 'normal', 'high', 'fancy'] as VisualQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleChangeVisualQuality(q)}
                      className={`py-1.5 text-xs font-bold rounded-md capitalize transition-colors cursor-pointer ${
                        visualQuality === q
                          ? q === 'fancy'
                            ? 'bg-purple-600 text-white'
                            : q === 'high'
                            ? 'bg-emerald-600 text-white'
                            : q === 'normal'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Frame Rate Toggle: 30 FPS vs 60 FPS */}
              <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white">Frame Rate Mode (Visual Only)</div>
                  <div className="text-[11px] text-slate-400">
                    30 FPS saves battery; 60 FPS adds smooth interpolated visuals at normal game speed
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleChangeTargetFps(30)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                      targetFps === 30
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    30 FPS
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeTargetFps(60)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                      targetFps === 60
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    60 FPS
                  </button>
                </div>
              </div>

              {/* Game Speed Toggle: 1.0x Normal vs 1.2x Fast */}
              <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Zap className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">Game Speed</div>
                    <div className="text-[11px] text-slate-400">
                      Switch between classic 1.0x pace and crisp 1.2x fast gameplay
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleChangeGameSpeed(1)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                      gameSpeed === 1
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    1.0x
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeGameSpeed(1.2)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                      gameSpeed === 1.2
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    1.2x Fast
                  </button>
                </div>
              </div>

              {/* Camera Look-Ahead & Pixel Rendering */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Camera Lead</div>
                    <div className="text-[10px] text-slate-400">Look ahead at high speed</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleCameraLookAhead}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors cursor-pointer shrink-0 ${
                      cameraLookAhead
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {cameraLookAhead ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Pixel Style</div>
                    <div className="text-[10px] text-slate-400">Smooth vs crisp edges</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleCrispPixels}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors cursor-pointer shrink-0 ${
                      crispPixels
                        ? 'bg-sky-600/25 border-sky-500 text-sky-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {crispPixels ? 'Crisp' : 'Smooth'}
                  </button>
                </div>
              </div>

              {/* Particles Toggle */}
              <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">Particles</div>
                    <div className="text-[11px] text-slate-400">
                      Toggle sparks, dust, splashes &amp; ambient background particles
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleParticles}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    particlesEnabled
                      ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {particlesEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Sound Effects Toggle & Volume */}
              <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {sfxEnabled ? (
                      <Volume2 className="w-4 h-4 text-blue-400 shrink-0" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <div>
                      <div className="text-xs font-bold text-white">Sound Effects (SFX)</div>
                      <div className="text-[11px] text-slate-400">
                        Jump, ring, spindash, spring &amp; impact volume ({Math.round(sfxVolume * 100)}%)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleSfx}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer shrink-0 ${
                      sfxEnabled
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                        : 'bg-rose-600/20 border-rose-500/50 text-rose-300'
                    }`}
                  >
                    {sfxEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={sfxVolume}
                  onChange={(e) => handleChangeSfxVolume(parseFloat(e.target.value))}
                  aria-label="SFX Volume"
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>

              {/* Undo All Editor Changes & Deleted Default Levels */}
              <div className="bg-amber-950/20 border border-amber-500/35 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-amber-200">
                      Undo All Editor Changes &amp; Deleted Default Levels
                    </div>
                    <div className="text-[11px] text-amber-300/75">
                      Restores all default zones &amp; special stages and removes editor edits while keeping Emeralds, Lives &amp; Options
                    </div>
                  </div>
                  {!confirmUndoEditorChanges && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmResetAll(false);
                        setConfirmUndoEditorChanges(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-600/25 hover:bg-amber-600 text-amber-200 hover:text-white border border-amber-500/50 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Undo Changes</span>
                    </button>
                  )}
                </div>

                {confirmUndoEditorChanges && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-500/30">
                    <span className="text-[11px] font-semibold text-amber-200">
                      Undo all level &amp; special stage edits &amp; restore deleted default levels?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmUndoEditorChanges(false)}
                        className="px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleUndoAllEditorChangesAndRestoreDefaultLevels}
                        className="px-3 py-1 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-md cursor-pointer"
                      >
                        Restore Default Levels
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Reset All Progress & Changes */}
              <div className="bg-rose-950/25 border border-rose-500/35 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-rose-200">
                      Reset All Progress &amp; Changes
                    </div>
                    <div className="text-[11px] text-rose-300/75">
                      Clears Emeralds, Lives, custom levels, special stages, tilesets, sounds &amp; options
                    </div>
                  </div>
                  {!confirmResetAll && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmUndoEditorChanges(false);
                        setConfirmResetAll(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-rose-600/25 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/50 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset All</span>
                    </button>
                  )}
                </div>

                {confirmResetAll && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rose-500/30">
                    <span className="text-[11px] font-semibold text-rose-200">
                      Erase all saved progress and restore defaults?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmResetAll(false)}
                        className="px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleResetAllProgressAndChanges}
                        className="px-3 py-1 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-md cursor-pointer"
                      >
                        Reset Everything Now
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmResetAll(false);
                  setConfirmUndoEditorChanges(false);
                  setShowSettingsModal(false);
                }}
                className="px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
