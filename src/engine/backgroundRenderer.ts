import { buildDefaultLayersFromLegacy } from '../data/backgroundPresets';
import {
  BackgroundLayer,
  CustomBackgroundConfig,
  TilesetConfig,
  VisualQuality,
} from '../types/engine';

const customBgImageCache = new Map<string, HTMLImageElement>();

function getCustomBgImage(dataUrl?: string): HTMLImageElement | null {
  if (!dataUrl) return null;
  let img = customBgImageCache.get(dataUrl);
  if (!img) {
    img = new Image();
    img.src = dataUrl;
    customBgImageCache.set(dataUrl, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawTintedLayer(
  ctx: CanvasRenderingContext2D,
  layer: BackgroundLayer,
  viewWidth: number,
  viewHeight: number,
  camCenterX: number,
  camCenterY: number,
  globalTick: number
) {
  if (!layer.visible || layer.opacity <= 0.005) return;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));

  const scrollDrift = globalTick * (layer.scrollSpeedX || 0);
  const pxOffset = -(camCenterX * layer.parallaxX) + scrollDrift + layer.offsetX;
  const pyOffset = -(camCenterY * layer.parallaxY) + layer.offsetY;
  const scale = Math.max(0.15, layer.scale || 1);
  const periodW = Math.max(48, (layer.width || 280) * scale);
  const elemH = Math.max(16, (layer.height || 160) * scale);
  const rotRad = ((layer.rotationDeg || 0) * Math.PI) / 180;

  const col1 = layer.tint || layer.colorPrimary || '#38BDF8';
  const col2 = layer.colorSecondary || '#0F172A';

  if (rotRad !== 0) {
    ctx.translate(viewWidth * 0.5, viewHeight * 0.5);
    ctx.rotate(rotRad);
    ctx.translate(-viewWidth * 0.5, -viewHeight * 0.5);
  }

  switch (layer.type) {
    case 'gradient_band': {
      const top = pyOffset;
      const g = ctx.createLinearGradient(0, top, 0, top + elemH);
      g.addColorStop(0, col1);
      g.addColorStop(1, col2);
      ctx.fillStyle = g;
      ctx.fillRect(0, top, viewWidth, elemH);
      break;
    }

    case 'stars': {
      const cnt = Math.max(5, Math.min(180, layer.count || 50));
      const areaH = Math.max(40, elemH);
      for (let i = 0; i < cnt; i++) {
        const rawX = i * 79.3 + pxOffset;
        const sx = ((rawX % viewWidth) + viewWidth) % viewWidth;
        const sy = pyOffset + ((i * 41.7) % areaH);
        const twinkle = 0.45 + 0.55 * Math.sin(globalTick * 0.06 + i * 1.3);
        ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * twinkle));
        ctx.fillStyle = i % 5 === 0 ? col2 : col1;
        const sz = (i % 4 === 0 ? 2.4 : 1.3) * scale;
        ctx.fillRect(sx, sy, sz, sz);
      }
      break;
    }

    case 'celestial': {
      const cx = (pxOffset % (viewWidth + 320)) + (layer.repeatX ? 0 : layer.offsetX * 0);
      const drawX = layer.repeatX ? ((cx % (viewWidth + 240)) + viewWidth + 240) % (viewWidth + 240) - 120 : layer.offsetX - camCenterX * layer.parallaxX * 0.2;
      const drawY = pyOffset;
      const r = Math.max(14, (layer.width || 96) * 0.42 * scale);

      // Soft atmospheric glow halo
      const halo = ctx.createRadialGradient(drawX, drawY, r * 0.4, drawX, drawY, r * 1.9);
      halo.addColorStop(0, col1);
      halo.addColorStop(0.55, col2);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Core celestial disc
      const discGrad = ctx.createLinearGradient(drawX, drawY - r, drawX, drawY + r);
      discGrad.addColorStop(0, col1);
      discGrad.addColorStop(1, col2);
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'clouds': {
      const startX = (pxOffset % periodW) - periodW;
      const yBase = pyOffset;
      const puffs = Math.max(2, Math.min(8, Math.round((layer.count || 4) * 0.6)));
      for (let bx = startX; bx < viewWidth + periodW; bx += periodW) {
        ctx.fillStyle = col2;
        ctx.beginPath();
        for (let p = 0; p < puffs; p++) {
          const rx = bx + 32 * scale + p * 26 * scale;
          const ry = yBase + (p % 2 === 0 ? 6 : -2) * scale;
          ctx.arc(rx, ry + 5 * scale, (18 + (p % 3) * 6) * scale, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.fillStyle = col1;
        ctx.beginPath();
        for (let p = 0; p < puffs; p++) {
          const rx = bx + 32 * scale + p * 26 * scale;
          const ry = yBase + (p % 2 === 0 ? 4 : -4) * scale;
          ctx.arc(rx, ry, (18 + (p % 3) * 6) * scale, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      break;
    }

    case 'mountains': {
      const startX = (pxOffset % periodW) - periodW;
      const baseY = Math.min(viewHeight + 80, pyOffset + elemH);
      const topY = pyOffset;
      for (let bx = startX; bx < viewWidth + periodW; bx += periodW) {
        ctx.fillStyle = col1;
        ctx.beginPath();
        ctx.moveTo(bx, baseY);
        ctx.lineTo(bx + periodW * 0.28, topY + elemH * 0.12);
        ctx.lineTo(bx + periodW * 0.54, topY + elemH * 0.42);
        ctx.lineTo(bx + periodW * 0.78, topY);
        ctx.lineTo(bx + periodW, baseY);
        ctx.closePath();
        ctx.fill();

        // Lit face highlight
        ctx.fillStyle = col2;
        ctx.beginPath();
        ctx.moveTo(bx + periodW * 0.28, topY + elemH * 0.12);
        ctx.lineTo(bx + periodW * 0.42, baseY);
        ctx.lineTo(bx + periodW * 0.54, topY + elemH * 0.42);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(bx + periodW * 0.78, topY);
        ctx.lineTo(bx + periodW * 0.89, baseY);
        ctx.lineTo(bx + periodW, baseY);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'hills': {
      const startX = (pxOffset % periodW) - periodW;
      const baseY = pyOffset + elemH;
      for (let bx = startX; bx < viewWidth + periodW; bx += periodW) {
        ctx.fillStyle = col1;
        ctx.beginPath();
        ctx.arc(bx + periodW * 0.5, baseY - elemH * 0.15, periodW * 0.48, Math.PI, 0);
        ctx.lineTo(bx + periodW, viewHeight);
        ctx.lineTo(bx, viewHeight);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = col2;
        ctx.beginPath();
        ctx.arc(bx + periodW * 0.5, baseY - elemH * 0.15, periodW * 0.36, Math.PI * 1.1, Math.PI * 1.9);
        ctx.fill();
      }
      break;
    }

    case 'trees': {
      const startX = (pxOffset % periodW) - periodW;
      const baseY = pyOffset + elemH;
      const treeCnt = Math.max(1, Math.min(6, layer.count || 3));
      for (let bx = startX; bx < viewWidth + periodW; bx += periodW) {
        for (let t = 0; t < treeCnt; t++) {
          const tx = bx + (t + 0.5) * (periodW / treeCnt);
          const th = elemH * (0.68 + (t % 2) * 0.22);
          const topTreeY = baseY - th;
          // Trunk
          ctx.fillStyle = col1;
          ctx.fillRect(tx - 4 * scale, topTreeY, 8 * scale, th + 20);
          // Canopy / Palm fronds
          ctx.fillStyle = col2;
          for (let f = 0; f < 5; f++) {
            const ang = -Math.PI + (f / 4) * Math.PI;
            ctx.beginPath();
            ctx.ellipse(
              tx + Math.cos(ang) * 18 * scale,
              topTreeY + Math.sin(ang) * 8 * scale,
              18 * scale,
              5 * scale,
              ang * 0.5,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
      }
      break;
    }

    case 'buildings': {
      const startX = (pxOffset % periodW) - periodW;
      const baseY = pyOffset + elemH;
      const cols = Math.max(2, Math.min(8, layer.count || 4));
      const bwUnit = periodW / cols;
      for (let bx = startX; bx < viewWidth + periodW; bx += periodW) {
        for (let i = 0; i < cols; i++) {
          const hFactor = 0.48 + ((i * 37) % 50) / 100;
          const bh = elemH * hFactor;
          const rx = bx + i * bwUnit + 3;
          const ry = baseY - bh;
          const rw = Math.max(10, bwUnit - 6);
          ctx.fillStyle = col1;
          ctx.fillRect(rx, ry, rw, bh + 40);
          // Illuminated windows
          ctx.fillStyle = col2;
          for (let wy = ry + 8; wy < baseY - 12; wy += 14) {
            for (let wx = rx + 5; wx < rx + rw - 7; wx += 10) {
              if ((wx + wy + i) % 3 !== 0) {
                ctx.fillRect(wx, wy, 4, 5);
              }
            }
          }
        }
      }
      break;
    }

    case 'water': {
      const waterY = pyOffset;
      const wg = ctx.createLinearGradient(0, waterY, 0, waterY + elemH);
      wg.addColorStop(0, col1);
      wg.addColorStop(1, col2);
      ctx.fillStyle = wg;
      ctx.fillRect(0, waterY, viewWidth, Math.max(viewHeight - waterY, elemH));

      // Parallax horizontal wave shimmer strips
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      const bands = Math.max(3, Math.min(14, layer.count || 7));
      for (let i = 0; i < bands; i++) {
        const yOff = waterY + (i / bands) * Math.min(elemH, viewHeight - waterY);
        const waveShift = ((pxOffset * (1 + i * 0.2) + globalTick * (0.4 + i * 0.15)) % 90 + 90) % 90;
        for (let wx = -90 + waveShift; wx < viewWidth + 90; wx += 90) {
          ctx.fillRect(wx, yOff, 32 + i * 3, 2);
        }
      }
      break;
    }

    case 'particles': {
      const cnt = Math.max(4, Math.min(120, layer.count || 20));
      const areaH = Math.max(60, elemH);
      for (let i = 0; i < cnt; i++) {
        const ex = (((i * 89 + pxOffset) % viewWidth) + viewWidth) % viewWidth;
        const ey = pyOffset + areaH - (((i * 43 + globalTick * 0.9) % areaH + areaH) % areaH);
        const pulse = 0.45 + 0.55 * Math.sin(globalTick * 0.1 + i);
        ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * pulse));
        ctx.fillStyle = i % 2 === 0 ? col1 : col2;
        ctx.beginPath();
        ctx.arc(ex, ey, (2.2 + (i % 3) * 0.9) * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'custom_shape': {
      const kind = layer.shapeKind || 'diamond';
      if (kind === 'grid') {
        const horizonY = pyOffset;
        const gridH = Math.max(40, viewHeight - horizonY);
        const gGrad = ctx.createLinearGradient(0, horizonY, 0, horizonY + gridH);
        gGrad.addColorStop(0, col2);
        gGrad.addColorStop(1, col1);
        ctx.fillStyle = gGrad;
        ctx.globalAlpha = layer.opacity * 0.45;
        ctx.fillRect(0, horizonY, viewWidth, gridH);
        ctx.globalAlpha = layer.opacity;
        ctx.strokeStyle = col1;
        ctx.lineWidth = 1.25;
        const rows = Math.max(4, Math.min(16, layer.count || 8));
        for (let y = 1; y <= rows; y++) {
          const py = horizonY + Math.pow(y / rows, 1.7) * gridH;
          ctx.beginPath();
          ctx.moveTo(0, py);
          ctx.lineTo(viewWidth, py);
          ctx.stroke();
        }
        const cx = viewWidth * 0.5;
        const step = Math.max(20, (layer.width || 40) * scale);
        const gOff = ((-pxOffset % step) + step) % step;
        for (let x = -viewWidth; x <= viewWidth * 2; x += step) {
          ctx.beginPath();
          ctx.moveTo(cx, horizonY);
          ctx.lineTo(x - gOff, viewHeight);
          ctx.stroke();
        }
      } else if (kind === 'crystal') {
        const startX = (pxOffset % periodW) - periodW;
        const cnt = Math.max(3, Math.min(10, layer.count || 6));
        for (let bx = startX; bx < viewWidth + periodW; bx += periodW) {
          ctx.fillStyle = col1;
          ctx.beginPath();
          ctx.moveTo(bx, pyOffset);
          for (let i = 0; i <= cnt; i++) {
            const cx = bx + (i / cnt) * periodW;
            const cy = i % 2 === 0 ? pyOffset + elemH * 0.65 : pyOffset + elemH * 0.22;
            ctx.lineTo(cx, cy);
          }
          ctx.lineTo(bx + periodW, pyOffset);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = col2;
          for (let i = 1; i < cnt; i += 2) {
            const cx = bx + (i / cnt) * periodW;
            ctx.fillRect(cx - 2, pyOffset + elemH * 0.35, 4 * scale, 8 * scale);
          }
        }
      } else {
        const startX = (pxOffset % periodW) - periodW;
        const sz = Math.max(12, Math.min(140, 32 * scale));
        for (let bx = startX; bx < viewWidth + periodW; bx += periodW) {
          const cx = bx + periodW * 0.5;
          const cy = pyOffset + elemH * 0.5;
          ctx.fillStyle = col1;
          ctx.strokeStyle = col2;
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (kind === 'circle') {
            ctx.arc(cx, cy, sz, 0, Math.PI * 2);
          } else if (kind === 'rect') {
            ctx.rect(cx - sz, cy - sz * 0.65, sz * 2, sz * 1.3);
          } else {
            ctx.moveTo(cx, cy - sz);
            ctx.lineTo(cx + sz, cy);
            ctx.lineTo(cx, cy + sz);
            ctx.lineTo(cx - sz, cy);
            ctx.closePath();
          }
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }

    case 'custom_image': {
      const img = getCustomBgImage(layer.imageDataUrl);
      if (img) {
        const dw = Math.max(24, (layer.width || img.naturalWidth) * scale);
        const dh = Math.max(24, (layer.height || img.naturalHeight) * scale);
        if (layer.repeatX !== false) {
          const startX = (pxOffset % dw) - dw;
          for (let bx = startX; bx < viewWidth + dw; bx += dw) {
            ctx.drawImage(img, bx, pyOffset, dw, dh);
          }
        } else {
          ctx.drawImage(img, pxOffset, pyOffset, dw, dh);
        }
        if (layer.tint) {
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = layer.tint;
          ctx.globalAlpha = layer.opacity * 0.35;
          ctx.fillRect(0, pyOffset, viewWidth, dh);
        }
      }
      break;
    }
  }

  ctx.restore();
}

export function renderBackgroundLayers(
  ctx: CanvasRenderingContext2D,
  viewWidth: number,
  viewHeight: number,
  camCenterX: number,
  camCenterY: number,
  customBackground: CustomBackgroundConfig | undefined,
  tileset: TilesetConfig,
  globalTick: number,
  particlesEnabled: boolean = true,
  visualQuality: VisualQuality = 'normal'
) {
  if (visualQuality === 'low') {
    const flatColor =
      customBackground?.skyMiddle ||
      customBackground?.skyBottom ||
      tileset.palette.skyBottom ||
      tileset.palette.skyTop;
    ctx.fillStyle = flatColor;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    return;
  }

  if (customBackground) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
    skyGrad.addColorStop(0, customBackground.skyTop || '#02040A');
    skyGrad.addColorStop(0.55, customBackground.skyMiddle || '#0B1329');
    skyGrad.addColorStop(1, customBackground.skyBottom || '#0E2856');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    if (visualQuality === 'high' || visualQuality === 'fancy') {
      const horizGlow = ctx.createLinearGradient(0, viewHeight * 0.45, 0, viewHeight);
      horizGlow.addColorStop(0, 'rgba(255, 255, 255, 0)');
      horizGlow.addColorStop(1, visualQuality === 'fancy' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.07)');
      ctx.fillStyle = horizGlow;
      ctx.fillRect(0, viewHeight * 0.45, viewWidth, viewHeight * 0.55);
    }

    const layers =
      customBackground.layers && customBackground.layers.length > 0
        ? customBackground.layers
        : buildDefaultLayersFromLegacy(customBackground);

    for (const layer of layers) {
      if (!particlesEnabled && layer.type === 'particles') continue;
      drawTintedLayer(ctx, layer, viewWidth, viewHeight, camCenterX, camCenterY, globalTick);
    }

    if (visualQuality === 'fancy') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      for (let b = 0; b < 4; b++) {
        const bx = ((viewWidth * (0.15 + b * 0.26) - camCenterX * 0.04) % (viewWidth + 240) + viewWidth + 240) % (viewWidth + 240) - 120;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 76, 0);
        ctx.lineTo(bx + 170, viewHeight);
        ctx.lineTo(bx + 35, viewHeight);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    return;
  }

  // Fallback Standard Zone Sky & Scenery
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
  skyGrad.addColorStop(0, tileset.palette.skyTop);
  skyGrad.addColorStop(1, tileset.palette.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  if (tileset.decorStyle === 'deathegg') {
    ctx.fillStyle = '#02040A';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    const starParallax = -((camCenterX * 0.05) % 320);
    for (let sx = starParallax - 320; sx < viewWidth + 320; sx += 160) {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(sx + 18, viewHeight * 0.16, 2, 2);
      ctx.fillRect(sx + 74, viewHeight * 0.28, 3, 3);
      ctx.fillRect(sx + 126, viewHeight * 0.19, 2, 2);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(sx + 48, viewHeight * 0.36, 2, 2);
      ctx.fillRect(sx + 142, viewHeight * 0.32, 2, 2);
    }

    const earthGrad = ctx.createLinearGradient(0, viewHeight * 0.42, 0, viewHeight * 0.72);
    earthGrad.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
    earthGrad.addColorStop(0.45, 'rgba(14, 165, 233, 0.32)');
    earthGrad.addColorStop(1, 'rgba(37, 99, 235, 0.58)');
    ctx.fillStyle = earthGrad;
    ctx.beginPath();
    ctx.ellipse(viewWidth * 0.5, viewHeight * 0.92, viewWidth * 0.85, viewHeight * 0.48, 0, Math.PI, 0);
    ctx.fill();

    const bulkheadOffset = -((camCenterX * 0.22) % 240);
    for (let bx = bulkheadOffset - 240; bx < viewWidth + 240; bx += 240) {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(bx, 0, 38, viewHeight);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, 0, 38, viewHeight);

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(bx, 0, 240, viewHeight * 0.14);
      ctx.fillRect(bx, viewHeight * 0.68, 240, viewHeight * 0.32);

      ctx.fillStyle = globalTick % 24 < 12 ? '#EF4444' : '#22C55E';
      ctx.fillRect(bx + 12, viewHeight * 0.25, 14, 6);
      ctx.fillStyle = globalTick % 24 < 12 ? '#FACC15' : '#38BDF8';
      ctx.fillRect(bx + 12, viewHeight * 0.35, 14, 6);
      ctx.fillRect(bx + 12, viewHeight * 0.45, 14, 6);
    }
  } else if (tileset.decorStyle === 'chemical') {
    const farOffset = -((camCenterX * 0.12) % 320);
    for (let mx = farOffset - 320; mx < viewWidth + 320; mx += 320) {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(mx + 10, viewHeight * 0.25, 64, viewHeight * 0.75);
      ctx.fillRect(mx + 90, viewHeight * 0.36, 88, viewHeight * 0.64);
      ctx.fillRect(mx + 195, viewHeight * 0.2, 54, viewHeight * 0.8);
      ctx.fillRect(mx + 260, viewHeight * 0.42, 48, viewHeight * 0.58);
      ctx.strokeStyle = '#1E3A8A';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(mx, viewHeight * 0.7);
      ctx.lineTo(mx + 320, viewHeight * 0.3);
      ctx.stroke();
    }
    const nearOffset = -((camCenterX * 0.28) % 240);
    for (let hx = nearOffset - 240; hx < viewWidth + 240; hx += 240) {
      ctx.fillStyle = '#172554';
      ctx.fillRect(hx + 24, viewHeight * 0.45, 44, viewHeight * 0.55);
      ctx.fillStyle = '#0284C7';
      ctx.fillRect(hx + 110, viewHeight * 0.5, 22, viewHeight * 0.5);
    }
  } else if (tileset.decorStyle === 'chemicalplant') {
    const farOffset = -((camCenterX * 0.12) % 300);
    for (let mx = farOffset - 300; mx < viewWidth + 300; mx += 300) {
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(mx + 12, viewHeight * 0.3, 72, viewHeight * 0.7);
      ctx.fillRect(mx + 130, viewHeight * 0.42, 96, viewHeight * 0.58);
      ctx.fillRect(mx + 246, viewHeight * 0.24, 48, viewHeight * 0.76);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(mx + 8, viewHeight * 0.3, 80, 10);
      ctx.fillRect(mx + 126, viewHeight * 0.42, 104, 8);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(mx + 12, viewHeight * 0.62, 72, 4);
      ctx.fillRect(mx + 130, viewHeight * 0.72, 96, 4);
    }
  } else if (tileset.decorStyle === 'cave') {
    const farOffset = -((camCenterX * 0.1) % 300);
    for (let mx = farOffset - 300; mx < viewWidth + 300; mx += 300) {
      ctx.fillStyle = '#2E1065';
      ctx.beginPath();
      ctx.moveTo(mx, viewHeight * 0.45);
      ctx.lineTo(mx + 40, viewHeight * 0.2);
      ctx.lineTo(mx + 70, viewHeight * 0.46);
      ctx.lineTo(mx + 120, viewHeight * 0.14);
      ctx.lineTo(mx + 160, viewHeight * 0.44);
      ctx.lineTo(mx + 220, viewHeight * 0.22);
      ctx.lineTo(mx + 300, viewHeight * 0.5);
      ctx.lineTo(mx + 300, 0);
      ctx.lineTo(mx, 0);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = tileset.palette.mountainFar;
    const farOffset = -((camCenterX * 0.12) % 320);
    for (let mx = farOffset - 320; mx < viewWidth + 320; mx += 320) {
      ctx.beginPath();
      ctx.moveTo(mx, viewHeight);
      ctx.lineTo(mx + 90, viewHeight * 0.42);
      ctx.lineTo(mx + 180, viewHeight * 0.62);
      ctx.lineTo(mx + 250, viewHeight * 0.36);
      ctx.lineTo(mx + 320, viewHeight);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = tileset.palette.hillNear;
    const nearOffset = -((camCenterX * 0.28) % 240);
    for (let hx = nearOffset - 240; hx < viewWidth + 240; hx += 240) {
      ctx.beginPath();
      ctx.arc(hx + 120, viewHeight * 0.82, 110, Math.PI, 0);
      ctx.lineTo(hx + 240, viewHeight);
      ctx.lineTo(hx, viewHeight);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (visualQuality === 'high' || visualQuality === 'fancy') {
    const atmo = ctx.createLinearGradient(0, viewHeight * 0.55, 0, viewHeight);
    atmo.addColorStop(0, 'rgba(255,255,255,0)');
    atmo.addColorStop(1, visualQuality === 'fancy' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.06)');
    ctx.fillStyle = atmo;
    ctx.fillRect(0, viewHeight * 0.55, viewWidth, viewHeight * 0.45);
  }
  if (visualQuality === 'fancy') {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let b = 0; b < 3; b++) {
      const bx = ((viewWidth * (0.2 + b * 0.3) - camCenterX * 0.05) % (viewWidth + 240) + viewWidth + 240) % (viewWidth + 240) - 120;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 68, 0);
      ctx.lineTo(bx + 150, viewHeight);
      ctx.lineTo(bx + 30, viewHeight);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
