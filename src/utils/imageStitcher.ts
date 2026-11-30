import {
  BASES,
  GRID,
  NODES,
  TRIBE_PALETTE,
  cellXY,
} from '../data/frozenMap';

export interface StitchParams {
  offsetX: number;
  offsetY: number;
  scaleB: number;
  autoTrim: boolean;
}

export interface GridTransform {
  ox: number; // stitched canvas X where canonical (0,0) starts
  oy: number; // stitched canvas Y where canonical (0,0) starts
  scale: number; // stitched pixels per canonical unit (1024 space)
}

export interface DetectedTribeHint {
  id: string;
  color: string;
  isMine: boolean;
  greenPinScore: number;
  thumbnailUrl: string;
}

export function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.readAsDataURL(file);
  });
}

function getDownsampledFeatures(
  img: HTMLImageElement,
  targetScale: number,
): { w: number; h: number; feat: Float32Array } {
  const w = Math.max(24, Math.round(img.naturalWidth * targetScale));
  const h = Math.max(24, Math.round(img.naturalHeight * targetScale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const luma = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    luma[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  // Combine luma & gradient magnitude for robust alignment across brightness shifts
  const feat = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = Math.abs(luma[i + 1] - luma[i - 1]);
      const gy = Math.abs(luma[i + w] - luma[i - w]);
      feat[i] = luma[i] * 0.55 + (gx + gy) * 0.45;
    }
  }
  return { w, h, feat };
}

/**
 * Pure-frontend automatic alignment of Left (imgA) and Right (imgB) screenshots
 * using masked Normalized Cross-Correlation on overlapping regions.
 */
export function autoAlignImages(
  imgA: HTMLImageElement,
  imgB: HTMLImageElement,
): StitchParams {
  const maxDim = Math.max(imgA.naturalWidth, imgA.naturalHeight, imgB.naturalWidth, imgB.naturalHeight);
  const dsScale = Math.min(1, 240 / Math.max(1, maxDim));

  const a = getDownsampledFeatures(imgA, dsScale);
  const b = getDownsampledFeatures(imgB, dsScale);

  // Exclude bottom-right corner (~28% w x 22% h) where game legend sits
  const isLegendA = (x: number, y: number) => x > a.w * 0.70 && y > a.h * 0.78;
  const isLegendB = (x: number, y: number) => x > b.w * 0.70 && y > b.h * 0.78;

  let bestScore = -Infinity;
  let bestDx = Math.round(a.w * 0.5);
  let bestDy = 0;

  const minDx = Math.max(8, Math.round(a.w * 0.08));
  const maxDx = Math.min(a.w - 16, Math.round(a.w * 0.90));
  const maxDy = Math.round(Math.max(a.h, b.h) * 0.16);

  const evalOffset = (dx: number, dy: number, step: number): number => {
    const xStart = Math.max(0, dx);
    const xEnd = Math.min(a.w, dx + b.w);
    const yStart = Math.max(0, dy);
    const yEnd = Math.min(a.h, dy + b.h);
    const ow = xEnd - xStart;
    const oh = yEnd - yStart;
    if (ow < 16 || oh < a.h * 0.55) return -Infinity;

    let sumA = 0;
    let sumB = 0;
    let count = 0;

    for (let y = yStart; y < yEnd; y += step) {
      const by = y - dy;
      for (let x = xStart; x < xEnd; x += step) {
        const bx = x - dx;
        if (isLegendA(x, y) || isLegendB(bx, by)) continue;
        sumA += a.feat[y * a.w + x];
        sumB += b.feat[by * b.w + bx];
        count++;
      }
    }
    if (count < 80) return -Infinity;

    const meanA = sumA / count;
    const meanB = sumB / count;
    let num = 0;
    let denA = 0;
    let denB = 0;

    for (let y = yStart; y < yEnd; y += step) {
      const by = y - dy;
      for (let x = xStart; x < xEnd; x += step) {
        const bx = x - dx;
        if (isLegendA(x, y) || isLegendB(bx, by)) continue;
        const va = a.feat[y * a.w + x] - meanA;
        const vb = b.feat[by * b.w + bx] - meanB;
        num += va * vb;
        denA += va * va;
        denB += vb * vb;
      }
    }

    const denom = Math.sqrt(denA * denB);
    if (denom < 1e-5) return -Infinity;
    return num / denom;
  };

  // Coarse pass
  for (let dx = minDx; dx <= maxDx; dx += 2) {
    for (let dy = -maxDy; dy <= maxDy; dy += 2) {
      const sc = evalOffset(dx, dy, 2);
      if (sc > bestScore) {
        bestScore = sc;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Fine pass at downsampled 1px resolution
  const cDx = bestDx;
  const cDy = bestDy;
  for (let dx = cDx - 4; dx <= cDx + 4; dx += 1) {
    for (let dy = cDy - 4; dy <= cDy + 4; dy += 1) {
      const sc = evalOffset(dx, dy, 1);
      if (sc > bestScore) {
        bestScore = sc;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Full-resolution local refinement around predicted offset
  const rawDx = Math.round(bestDx / dsScale);
  const rawDy = Math.round(bestDy / dsScale);
  const refined = refineFullResOffset(imgA, imgB, rawDx, rawDy);

  return {
    offsetX: refined.dx,
    offsetY: refined.dy,
    scaleB: 1,
    autoTrim: true,
  };
}

function refineFullResOffset(
  imgA: HTMLImageElement,
  imgB: HTMLImageElement,
  initDx: number,
  initDy: number,
): { dx: number; dy: number } {
  const wA = imgA.naturalWidth;
  const hA = imgA.naturalHeight;
  const wB = imgB.naturalWidth;
  const hB = imgB.naturalHeight;

  const ax0 = Math.max(0, initDx - 6);
  const ax1 = Math.min(wA, initDx + 6 + wB);
  const ay0 = Math.max(0, initDy - 6);
  const ay1 = Math.min(hA, initDy + 6 + hB);

  const bx0 = Math.max(0, -(initDx + 6));
  const bx1 = Math.min(wB, wA - (initDx - 6));
  const by0 = Math.max(0, -(initDy + 6));
  const by1 = Math.min(hB, hA - (initDy - 6));

  const aw = ax1 - ax0;
  const ah = ay1 - ay0;
  const bw = bx1 - bx0;
  const bh = by1 - by0;
  if (aw < 20 || ah < 40 || bw < 20 || bh < 40) {
    return { dx: initDx, dy: initDy };
  }

  const cA = document.createElement('canvas');
  cA.width = aw;
  cA.height = ah;
  const gA = cA.getContext('2d', { willReadFrequently: true })!;
  gA.drawImage(imgA, ax0, ay0, aw, ah, 0, 0, aw, ah);
  const dA = gA.getImageData(0, 0, aw, ah).data;

  const cB = document.createElement('canvas');
  cB.width = bw;
  cB.height = bh;
  const gB = cB.getContext('2d', { willReadFrequently: true })!;
  gB.drawImage(imgB, bx0, by0, bw, bh, 0, 0, bw, bh);
  const dB = gB.getImageData(0, 0, bw, bh).data;

  let bestDx = initDx;
  let bestDy = initDy;
  let bestSad = Infinity;
  const step = 4;

  for (let dy = initDy - 6; dy <= initDy + 6; dy++) {
    for (let dx = initDx - 6; dx <= initDx + 6; dx++) {
      const xStart = Math.max(ax0, dx);
      const xEnd = Math.min(ax1, dx + wB);
      const yStart = Math.max(ay0, dy);
      const yEnd = Math.min(ay1, dy + hB);
      if (xEnd - xStart < 20 || yEnd - yStart < 40) continue;

      let sad = 0;
      let cnt = 0;
      for (let y = yStart; y < yEnd; y += step) {
        const by = y - dy;
        for (let x = xStart; x < xEnd; x += step) {
          const bx = x - dx;
          // Skip bottom-right legend regions
          if ((x > wA * 0.70 && y > hA * 0.78) || (bx > wB * 0.70 && by > hB * 0.78)) continue;
          const ia = ((y - ay0) * aw + (x - ax0)) * 4;
          const ib = ((by - by0) * bw + (bx - bx0)) * 4;
          sad +=
            Math.abs(dA[ia] - dB[ib]) +
            Math.abs(dA[ia + 1] - dB[ib + 1]) +
            Math.abs(dA[ia + 2] - dB[ib + 2]);
          cnt++;
        }
      }
      if (cnt > 100) {
        const avg = sad / cnt;
        if (avg < bestSad) {
          bestSad = avg;
          bestDx = dx;
          bestDy = dy;
        }
      }
    }
  }

  return { dx: bestDx, dy: bestDy };
}

/**
 * Stitch left and right images onto an HTMLCanvasElement.
 * Uses smart overlap blending so right image covers left image's bottom-right legend,
 * while feathering the left edge of right image smoothly.
 */
export function renderStitchedCanvas(
  imgA: HTMLImageElement,
  imgB: HTMLImageElement,
  params: StitchParams,
  options?: { opacityB?: number; showBoxB?: boolean },
): HTMLCanvasElement {
  const wA = imgA.naturalWidth;
  const hA = imgA.naturalHeight;
  const wB = Math.max(1, Math.round(imgB.naturalWidth * params.scaleB));
  const hB = Math.max(1, Math.round(imgB.naturalHeight * params.scaleB));

  const minX = Math.min(0, params.offsetX);
  const minY = Math.min(0, params.offsetY);
  const maxX = Math.max(wA, params.offsetX + wB);
  const maxY = Math.max(hA, params.offsetY + hB);

  const ax = -minX;
  const ay = -minY;
  const bx = params.offsetX - minX;
  const by = params.offsetY - minY;

  let outX = 0;
  let outY = 0;
  const outW = Math.max(1, Math.round(maxX - minX));
  let outH = Math.max(1, Math.round(maxY - minY));

  if (params.autoTrim) {
    const interTop = Math.max(ay, by);
    const interBot = Math.min(ay + hA, by + hB);
    if (interBot - interTop > outH * 0.7) {
      outY = interTop;
      outH = Math.round(interBot - interTop);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#08101a';
  ctx.fillRect(0, 0, outW, outH);

  // Draw Left Image A
  ctx.drawImage(imgA, ax - outX, ay - outY, wA, hA);

  // Prepare feathered Right Image B using a SINGLE destination-in gradient pass across [0..wB]
  const bCanvas = document.createElement('canvas');
  bCanvas.width = wB;
  bCanvas.height = hB;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.drawImage(imgB, 0, 0, wB, hB);

  const featherW = Math.min(28, Math.round(wB * 0.08));
  if (featherW > 2 && !(options?.opacityB !== undefined && options.opacityB < 1)) {
    bCtx.globalCompositeOperation = 'destination-in';
    const grad = bCtx.createLinearGradient(0, 0, wB, 0);
    const stop = Math.min(0.4, featherW / wB);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(stop, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, wB, hB);
  }

  ctx.save();
  if (options?.opacityB !== undefined) {
    ctx.globalAlpha = options.opacityB;
  }
  ctx.drawImage(bCanvas, bx - outX, by - outY);
  ctx.restore();

  if (options?.showBoxB) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(bx - outX + 1.5, by - outY + 1.5, wB - 3, hB - 3);
    ctx.restore();
  }

  return canvas;
}

/**
 * Automatically align the canonical 1024x1024 Frozen Throne node map onto the stitched image
 * by matching the 23 golden circular node icons against detected golden-yellow pixel clusters.
 */
export function autoCalibrateGridOnCanvas(canvas: HTMLCanvasElement): GridTransform {
  const W = canvas.width;
  const H = canvas.height;
  const ds = Math.min(1, 260 / Math.max(W, H));
  const dw = Math.max(32, Math.round(W * ds));
  const dh = Math.max(32, Math.round(H * ds));

  const tmp = document.createElement('canvas');
  tmp.width = dw;
  tmp.height = dh;
  const ctx = tmp.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, dw, dh);
  const { data } = ctx.getImageData(0, 0, dw, dh);

  // Build golden icon heatmap (bases, crystals, fortresses, throne all share golden rings)
  const gold = new Float32Array(dw * dh);
  for (let i = 0; i < dw * dh; i++) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    if (r > 155 && g > 140 && b < 115 && r - b > 55 && g - b > 45) {
      gold[i] = 1;
    }
  }

  // Box blur (radius 3) so candidate coordinates have smooth attraction basin
  const blurred = new Float32Array(dw * dh);
  const rad = 3;
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      let acc = 0;
      let cnt = 0;
      for (let dy = -rad; dy <= rad; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= dh) continue;
        for (let dx = -rad; dx <= rad; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= dw) continue;
          acc += gold[yy * dw + xx];
          cnt++;
        }
      }
      blurred[y * dw + x] = acc / Math.max(1, cnt);
    }
  }

  const anchors: { x: number; y: number; w: number }[] = [
    ...BASES.map((b) => ({ x: b.x, y: b.y, w: b.id === 'b2' || b.id === 'b7' ? 1.5 : 1.1 })),
    ...NODES.map((n) => ({
      x: n.x,
      y: n.y,
      w: n.id === 'throne' ? 2.2 : n.type === 'tower' ? 1.4 : 1.0,
    })),
  ];

  // Canonical span: x ~ [68..957] -> width ~889, y ~ [64..917] -> height ~853
  const minDimDs = Math.min(dw, dh);
  const baseScaleGuess = (dw / 1024) * 0.96;

  let bestScore = -1;
  let bestScale = baseScaleGuess;
  let bestOx = (dw - 1024 * baseScaleGuess) / 2;
  let bestOy = (dh - 1024 * baseScaleGuess) / 2;

  const evalTransform = (scale: number, ox: number, oy: number): number => {
    let sum = 0;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const px = Math.round(ox + a.x * scale);
      const py = Math.round(oy + a.y * scale);
      if (px < 0 || px >= dw || py < 0 || py >= dh) continue;
      sum += blurred[py * dw + px] * a.w;
    }
    return sum;
  };

  const scaleMin = Math.max(minDimDs / 1450, baseScaleGuess * 0.72);
  const scaleMax = Math.min(dw / 750, baseScaleGuess * 1.25);

  for (let s = scaleMin; s <= scaleMax; s += (scaleMax - scaleMin) / 14) {
    const oxMin = -dw * 0.12;
    const oxMax = dw * 0.20;
    const oyMin = -dh * 0.10;
    const oyMax = dh * 0.18;
    for (let ox = oxMin; ox <= oxMax; ox += 4) {
      for (let oy = oyMin; oy <= oyMax; oy += 4) {
        const sc = evalTransform(s, ox, oy);
        if (sc > bestScore) {
          bestScore = sc;
          bestScale = s;
          bestOx = ox;
          bestOy = oy;
        }
      }
    }
  }

  // Fine local search
  const sCenter = bestScale;
  const oxCenter = bestOx;
  const oyCenter = bestOy;
  for (let s = sCenter * 0.95; s <= sCenter * 1.05; s += sCenter * 0.01) {
    for (let ox = oxCenter - 5; ox <= oxCenter + 5; ox += 1) {
      for (let oy = oyCenter - 5; oy <= oyCenter + 5; oy += 1) {
        const sc = evalTransform(s, ox, oy);
        if (sc > bestScore) {
          bestScore = sc;
          bestScale = s;
          bestOx = ox;
          bestOy = oy;
        }
      }
    }
  }

  return {
    ox: bestOx / ds,
    oy: bestOy / ds,
    scale: bestScale / ds,
  };
}

function closestPaletteColor(r: number, g: number, b: number, used: Set<string>): string {
  const hexToRgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  let bestColor = TRIBE_PALETTE[0];
  let bestDist = Infinity;

  for (const cand of TRIBE_PALETTE) {
    const [cr, cg, cb] = hexToRgb(cand);
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2 + (used.has(cand) ? 6500 : 0);
    if (d < bestDist) {
      bestDist = d;
      bestColor = cand;
    }
  }
  return bestColor;
}

/**
 * Sample base hex colors, detect green "当前位置" marker, and crop nameplate thumbnails
 * for easy manual confirmation/entry.
 */
export function analyzeTribesFromStitched(
  canvas: HTMLCanvasElement,
  gt: GridTransform,
): DetectedTribeHint[] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const W = canvas.width;
  const H = canvas.height;
  const imgData = ctx.getImageData(0, 0, W, H).data;

  const usedColors = new Set<string>();
  const hints: DetectedTribeHint[] = [];

  BASES.forEach((base) => {
    // 1) Detect green pin marker near upper-right / circumference of base icon
    const cx = gt.ox + base.x * gt.scale;
    const cy = gt.oy + base.y * gt.scale;
    const scanR = Math.max(12, Math.round(36 * gt.scale));
    let greenScore = 0;

    for (let dy = -scanR; dy <= scanR; dy++) {
      const py = Math.round(cy + dy);
      if (py < 0 || py >= H) continue;
      for (let dx = -scanR; dx <= scanR; dx++) {
        const px = Math.round(cx + dx);
        if (px < 0 || px >= W) continue;
        const idx = (py * W + px) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        if (g > 135 && g - r > 45 && g - b > 45) {
          greenScore++;
        }
      }
    }

    // 2) Sample chromatic pixels inside the base's outer hexes (excluding icon center)
    const occCells = GRID.occ[base.id] || [];
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let colorCnt = 0;

    occCells.forEach((cell) => {
      const [cellCanX, cellCanY] = cellXY(cell);
      // Skip pixels too close to the golden circular badge itself
      if (Math.hypot(cellCanX - base.x, cellCanY - base.y) < 22) return;
      const sx = gt.ox + cellCanX * gt.scale;
      const sy = gt.oy + cellCanY * gt.scale;
      const rBox = Math.max(4, Math.round(12 * gt.scale));

      for (let dy = -rBox; dy <= rBox; dy += 2) {
        const py = Math.round(sy + dy);
        if (py < 0 || py >= H) continue;
        for (let dx = -rBox; dx <= rBox; dx += 2) {
          const px = Math.round(sx + dx);
          if (px < 0 || px >= W) continue;
          const idx = (py * W + px) * 4;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          // Filter out dark navy sea background & bright yellow borders
          const isYellowBorder = r > 170 && g > 160 && b < 115;
          if (!isYellowBorder && mx > 65 && mx - mn > 22) {
            sumR += r;
            sumG += g;
            sumB += b;
            colorCnt++;
          }
        }
      }
    });

    const pickedColor =
      colorCnt > 12
        ? closestPaletteColor(sumR / colorCnt, sumG / colorCnt, sumB / colorCnt, usedColors)
        : base.defaultColor;
    usedColors.add(pickedColor);

    // 3) Crop crisp nameplate thumbnail right below the base icon
    const cropW = Math.round(220 * gt.scale);
    const cropH = Math.round(68 * gt.scale);
    const sx0 = Math.max(0, Math.min(W - cropW, Math.round(cx - cropW / 2)));
    const sy0 = Math.max(0, Math.min(H - cropH, Math.round(cy + 14 * gt.scale)));

    const thumb = document.createElement('canvas');
    thumb.width = 220;
    thumb.height = 68;
    const tCtx = thumb.getContext('2d')!;
    tCtx.fillStyle = '#0c1623';
    tCtx.fillRect(0, 0, 220, 68);
    if (cropW > 4 && cropH > 4) {
      tCtx.drawImage(canvas, sx0, sy0, cropW, cropH, 0, 0, 220, 68);
    }

    hints.push({
      id: base.id,
      color: pickedColor,
      isMine: false,
      greenPinScore: greenScore,
      thumbnailUrl: thumb.toDataURL('image/png'),
    });
  });

  // Mark the base with strongest green "当前位置" pin score as mine
  let bestPinIdx = -1;
  let bestPinScore = 8;
  hints.forEach((h, i) => {
    if (h.greenPinScore > bestPinScore) {
      bestPinScore = h.greenPinScore;
      bestPinIdx = i;
    }
  });
  if (bestPinIdx >= 0) {
    hints[bestPinIdx].isMine = true;
  }

  return hints;
}
