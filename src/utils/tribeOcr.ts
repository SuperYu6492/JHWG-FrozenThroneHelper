import * as ort from 'onnxruntime-web/wasm';
import { BASES, BaseDef } from '../data/frozenMap';
import { DetectedTribeHint, GridTransform, loadImageFromSrc } from './imageStitcher';

export type OcrEnginePhase =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'offline'
  | 'error';

export interface OcrPreloadState {
  phase: OcrEnginePhase;
  progress: number; // 0..100
  cached: boolean;
  errorMessage?: string;
}

type AssetKey = 'ort-wasm-mjs' | 'ort-wasm' | 'ppocr-det' | 'ppocr-rec' | 'ppocr-keys';

interface AssetSpec {
  key: AssetKey;
  npmPath: string;
  approxBytes: number;
  kind: 'binary' | 'text';
}

const ORT_WASM_VERSION = '1.31.1';
const OCR_MODELS_VERSION = '1.4.2';

const ASSET_SPECS: AssetSpec[] = [
  {
    key: 'ort-wasm-mjs',
    npmPath: `onnxruntime-web@${ORT_WASM_VERSION}/dist/ort-wasm-simd-threaded.mjs`,
    approxBytes: 24_738,
    kind: 'text',
  },
  {
    key: 'ort-wasm',
    npmPath: `onnxruntime-web@${ORT_WASM_VERSION}/dist/ort-wasm-simd-threaded.wasm`,
    approxBytes: 14_848_852,
    kind: 'binary',
  },
  {
    key: 'ppocr-det',
    npmPath: `@gutenye/ocr-models@${OCR_MODELS_VERSION}/assets/ch_PP-OCRv4_det_infer.onnx`,
    approxBytes: 4_745_517,
    kind: 'binary',
  },
  {
    key: 'ppocr-rec',
    npmPath: `@gutenye/ocr-models@${OCR_MODELS_VERSION}/assets/ch_PP-OCRv4_rec_infer.onnx`,
    approxBytes: 10_822_323,
    kind: 'binary',
  },
  {
    key: 'ppocr-keys',
    npmPath: `@gutenye/ocr-models@${OCR_MODELS_VERSION}/assets/ppocr_keys_v1.txt`,
    approxBytes: 26_249,
    kind: 'text',
  },
];

// Mainland-China-friendly + global CORS-enabled npm CDNs
const CDN_MIRRORS = [
  'https://cdn.jsdelivr.net/npm/',
  'https://fastly.jsdelivr.net/npm/',
  'https://gcore.jsdelivr.net/npm/',
  'https://unpkg.com/',
];

const IDB_NAME = 'frozen_throne_ocr_cache_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'assets';

const memoryCache = new Map<AssetKey, ArrayBuffer | string>();
let currentState: OcrPreloadState = {
  phase: 'idle',
  progress: 0,
  cached: false,
};

const listeners = new Set<(state: OcrPreloadState) => void>();
let preloaderStarted = false;
let inflightPreload: Promise<void> | null = null;
let inflightSessions: Promise<{
  det: ort.InferenceSession;
  rec: ort.InferenceSession;
  dict: string[];
}> | null = null;

function emitState(patch: Partial<OcrPreloadState>) {
  currentState = { ...currentState, ...patch };
  listeners.forEach((fn) => {
    try {
      fn(currentState);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getOcrPreloadState(): OcrPreloadState {
  return currentState;
}

export function subscribeOcrPreloadState(
  cb: (state: OcrPreloadState) => void,
): () => void {
  listeners.add(cb);
  cb(currentState);
  return () => {
    listeners.delete(cb);
  };
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function openAssetDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          cachedDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });

  return cachedDbPromise;
}

async function idbGet(key: AssetKey): Promise<ArrayBuffer | string | null> {
  const mem = memoryCache.get(key);
  if (mem !== undefined) return mem;

  const db = await openAssetDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result as { key: AssetKey; data?: ArrayBuffer | string } | undefined;
        if (val?.data !== undefined) {
          memoryCache.set(key, val.data);
          resolve(val.data);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: AssetKey, data: ArrayBuffer | string): Promise<void> {
  memoryCache.set(key, data);
  const db = await openAssetDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ key, data, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function areAllAssetsCached(): Promise<boolean> {
  for (const spec of ASSET_SPECS) {
    const val = await idbGet(spec.key);
    if (val === null) return false;
  }
  return true;
}

async function fetchWithProgressAndFallback(
  spec: AssetSpec,
  onBytes: (received: number, total: number) => void,
): Promise<ArrayBuffer | string> {
  let lastErr: unknown = null;

  for (const base of CDN_MIRRORS) {
    const url = `${base}${spec.npmPath}`;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);

    try {
      const res = await fetch(url, {
        mode: 'cors',
        credentials: 'omit',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const contentLenHeader = Number(res.headers.get('content-length') || 0);
      const expectedTotal = contentLenHeader > 0 ? contentLenHeader : spec.approxBytes;

      if (!res.body) {
        if (spec.kind === 'text') {
          const txt = await res.text();
          onBytes(expectedTotal, expectedTotal);
          window.clearTimeout(timeoutId);
          return txt;
        }
        const buf = await res.arrayBuffer();
        onBytes(buf.byteLength, Math.max(expectedTotal, buf.byteLength));
        window.clearTimeout(timeoutId);
        return buf;
      }

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          onBytes(received, Math.max(expectedTotal, received));
        }
      }

      window.clearTimeout(timeoutId);
      const merged = new Uint8Array(received);
      let offset = 0;
      for (const ch of chunks) {
        merged.set(ch, offset);
        offset += ch.byteLength;
      }

      if (spec.kind === 'text') {
        return new TextDecoder('utf-8').decode(merged);
      }
      return merged.buffer;
    } catch (err) {
      window.clearTimeout(timeoutId);
      lastErr = err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error(`无法下载识别资源 (${spec.key})`);
}

/**
 * Download missing OCR assets from CDN mirrors with byte progress & IndexedDB persistence.
 */
export function preloadOcrAssets(): Promise<void> {
  if (inflightPreload) return inflightPreload;

  inflightPreload = (async () => {
    try {
      const alreadyCached = await areAllAssetsCached();
      if (alreadyCached) {
        emitState({ phase: 'ready', progress: 100, cached: true, errorMessage: undefined });
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        emitState({
          phase: 'offline',
          progress: 0,
          cached: false,
          errorMessage: '当前离线，联网后将自动预载识别模型',
        });
        return;
      }

      emitState({ phase: 'downloading', progress: 1, cached: false, errorMessage: undefined });

      const totalApprox = ASSET_SPECS.reduce((sum, s) => sum + s.approxBytes, 0);
      const loadedByKey = new Map<AssetKey, number>();

      // Seed already-cached partial assets
      for (const spec of ASSET_SPECS) {
        const existing = await idbGet(spec.key);
        if (existing !== null) {
          loadedByKey.set(spec.key, spec.approxBytes);
        } else {
          loadedByKey.set(spec.key, 0);
        }
      }

      const updateOverallProgress = () => {
        let sum = 0;
        loadedByKey.forEach((v) => {
          sum += v;
        });
        const pct = Math.max(1, Math.min(99, Math.round((sum / totalApprox) * 100)));
        emitState({ phase: 'downloading', progress: pct, cached: false });
      };

      updateOverallProgress();

      for (const spec of ASSET_SPECS) {
        const existing = await idbGet(spec.key);
        if (existing !== null) continue;

        const data = await fetchWithProgressAndFallback(spec, (received) => {
          loadedByKey.set(spec.key, Math.min(spec.approxBytes, received));
          updateOverallProgress();
        });
        loadedByKey.set(spec.key, spec.approxBytes);
        await idbPut(spec.key, data);
        updateOverallProgress();
      }

      emitState({ phase: 'ready', progress: 100, cached: true, errorMessage: undefined });
    } catch (err) {
      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      emitState({
        phase: offlineNow ? 'offline' : 'error',
        progress: 0,
        cached: false,
        errorMessage: offlineNow
          ? '网络已断开，联网后将自动恢复预载'
          : err instanceof Error
            ? err.message
            : '识别模型预载失败',
      });
      throw err;
    } finally {
      inflightPreload = null;
    }
  })();

  return inflightPreload;
}

function scheduleIdlePreload() {
  const trigger = () => {
    void preloadOcrAssets().catch(() => {
      // Background preload failures remain silent until user triggers OCR
    });
  };
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(() => trigger(), { timeout: 2500 });
  } else {
    window.setTimeout(trigger, 1400);
  }
}

/**
 * Initialize background online detection + idle preloading once per app lifecycle.
 */
export function startOcrAutoPreloader(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (preloaderStarted) return () => {};
  preloaderStarted = true;

  emitState({ phase: 'checking' });

  void areAllAssetsCached().then((cached) => {
    if (cached) {
      emitState({ phase: 'ready', progress: 100, cached: true, errorMessage: undefined });
      return;
    }
    if (navigator.onLine) {
      scheduleIdlePreload();
    } else {
      emitState({
        phase: 'offline',
        progress: 0,
        cached: false,
        errorMessage: '当前离线，联网后将自动预载识别模型',
      });
    }
  });

  const handleOnline = () => {
    if (currentState.cached) return;
    scheduleIdlePreload();
  };

  const handleOffline = () => {
    if (currentState.cached) return;
    if (currentState.phase !== 'downloading') {
      emitState({
        phase: 'offline',
        cached: false,
        errorMessage: '当前离线，联网后将自动预载识别模型',
      });
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

async function ensureOcrSessions() {
  if (inflightSessions) return inflightSessions;

  inflightSessions = (async () => {
    const cached = await areAllAssetsCached();
    if (!cached) {
      await preloadOcrAssets();
    }

    const wasmMjsTxt = await idbGet('ort-wasm-mjs');
    const wasmBuf = await idbGet('ort-wasm');
    const detBuf = await idbGet('ppocr-det');
    const recBuf = await idbGet('ppocr-rec');
    const keysTxt = await idbGet('ppocr-keys');

    if (
      typeof wasmMjsTxt !== 'string' ||
      !(wasmBuf instanceof ArrayBuffer) ||
      !(detBuf instanceof ArrayBuffer) ||
      !(recBuf instanceof ArrayBuffer) ||
      typeof keysTxt !== 'string'
    ) {
      throw new Error('识别资源未完整缓存，请检查网络连接后重试');
    }

    // Single-threaded main-thread WASM loaded purely from IndexedDB Blob/Buffer
    const mjsBlobUrl = URL.createObjectURL(
      new Blob([wasmMjsTxt], { type: 'text/javascript' }),
    );
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = { mjs: mjsBlobUrl };
    ort.env.wasm.wasmBinary = wasmBuf.slice(0);

    const sessionOpts: ort.InferenceSession.SessionOptions = {
      executionProviders: ['wasm'],
    };

    try {
      const det = await ort.InferenceSession.create(new Uint8Array(detBuf), sessionOpts);
      const rec = await ort.InferenceSession.create(new Uint8Array(recBuf), sessionOpts);

      // Release ~30MB raw buffers from JS heap once copied into WASM sessions (IndexedDB retains cache)
      memoryCache.delete('ort-wasm');
      memoryCache.delete('ort-wasm-mjs');
      memoryCache.delete('ppocr-det');
      memoryCache.delete('ppocr-rec');
      ort.env.wasm.wasmBinary = undefined;

      const dict = [...keysTxt.split(/\r?\n/), ' '];
      return { det, rec, dict };
    } finally {
      URL.revokeObjectURL(mjsBlobUrl);
    }
  })().catch((err) => {
    inflightSessions = null;
    throw err;
  });

  return inflightSessions;
}

function canvasToBgrTensor(canvas: HTMLCanvasElement): ort.Tensor {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const w = canvas.width;
  const h = canvas.height;
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const planeSize = w * h;
  const data = new Float32Array(3 * planeSize);

  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    // PP-OCRv4 ONNX expects BGR planes scaled to [0, 1]
    data[i] = rgba[p + 2] / 255;
    data[planeSize + i] = rgba[p + 1] / 255;
    data[planeSize * 2 + i] = rgba[p] / 255;
  }

  return new ort.Tensor('float32', data, [1, 3, h, w]);
}

interface TextBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Pure-TypeScript connected-component text box extraction from DBNet probability map,
 * eliminating OpenCV.js / Clipper bundle overhead.
 */
function extractTextBoxesFromProbMap(
  probData: Float32Array,
  w: number,
  h: number,
  threshold = 0.2,
): TextBox[] {
  const visited = new Uint8Array(w * h);
  const rawBoxes: TextBox[] = [];
  const queue = new Int32Array(w * h);

  const dx8 = [-1, 0, 1, -1, 1, -1, 0, 1];
  const dy8 = [-1, -1, -1, 0, 0, 1, 1, 1];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const startIdx = y * w + x;
      if (visited[startIdx] || probData[startIdx] <= threshold) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let d = 0; d < 8; d++) {
          const nx = cx + dx8[d];
          const ny = cy + dy8[d];
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const nIdx = ny * w + nx;
          if (!visited[nIdx] && probData[nIdx] > threshold) {
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (area >= 12 && bw >= 4 && bh >= 4) {
        rawBoxes.push({ x: minX, y: minY, w: bw, h: bh });
      }
    }
  }

  if (rawBoxes.length === 0) return [];

  // Merge character/word fragments lying on the same horizontal text line
  rawBoxes.sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: TextBox[] = [];

  for (const box of rawBoxes) {
    const cy = box.y + box.h / 2;
    const match = merged.find((m) => {
      const mCy = m.y + m.h / 2;
      const maxH = Math.max(m.h, box.h);
      const sameLine = Math.abs(cy - mCy) <= maxH * 0.65;
      const xGap = Math.max(0, Math.max(m.x, box.x) - Math.min(m.x + m.w, box.x + box.w));
      return sameLine && xGap <= maxH * 1.15;
    });

    if (match) {
      const x0 = Math.min(match.x, box.x);
      const y0 = Math.min(match.y, box.y);
      const x1 = Math.max(match.x + match.w, box.x + box.w);
      const y1 = Math.max(match.y + match.h, box.y + box.h);
      match.x = x0;
      match.y = y0;
      match.w = x1 - x0;
      match.h = y1 - y0;
    } else {
      merged.push({ ...box });
    }
  }

  // Unclip-style expansion so outer glyph strokes aren't clipped
  return merged
    .map((b) => {
      const padX = Math.max(7, Math.round(b.h * 0.42));
      const padY = Math.max(5, Math.round(b.h * 0.34));
      const x0 = Math.max(0, b.x - padX);
      const y0 = Math.max(0, b.y - padY);
      const x1 = Math.min(w, b.x + b.w + padX);
      const y1 = Math.min(h, b.y + b.h + padY);
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    })
    .filter((b) => b.w >= 8 && b.h >= 8)
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function decodeCtcOutput(
  output: ort.Tensor,
  dict: string[],
): { text: string; confidence: number } {
  const dims = output.dims;
  const seqLen = dims[1];
  const dictLen = dims[2];
  const raw = output.data as Float32Array;

  const indices: number[] = [];
  const probs: number[] = [];

  for (let t = 0; t < seqLen; t++) {
    const baseOffset = t * dictLen;
    let maxVal = Number.NEGATIVE_INFINITY;
    let maxIdx = 0;
    for (let c = 0; c < dictLen; c++) {
      const v = raw[baseOffset + c];
      if (v > maxVal) {
        maxVal = v;
        maxIdx = c;
      }
    }
    indices.push(maxIdx);
    probs.push(maxVal);
  }

  const chars: string[] = [];
  const charProbs: number[] = [];

  for (let i = 0; i < indices.length; i++) {
    const token = indices[i];
    if (token === 0) continue; // CTC blank
    if (i > 0 && indices[i - 1] === token) continue;
    const ch = dict[token - 1];
    if (ch !== undefined) {
      chars.push(ch);
      charProbs.push(probs[i]);
    }
  }

  if (chars.length === 0) {
    return { text: '', confidence: 0 };
  }

  const meanConf = charProbs.reduce((s, p) => s + p, 0) / charProbs.length;
  return { text: chars.join(''), confidence: meanConf };
}

function cleanRecognizedTribeName(raw: string): string {
  return raw
    .replace(/^[\s'"`.,:;·•|/\\-]+|[\s'"`.,:;·•|/\\-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function buildNameplateCanvas(
  base: BaseDef,
  hint: DetectedTribeHint | undefined,
  stitchedCanvas: HTMLCanvasElement | null,
  gt: GridTransform,
): Promise<HTMLCanvasElement | null> {
  if (stitchedCanvas) {
    const W = stitchedCanvas.width;
    const H = stitchedCanvas.height;
    const cx = gt.ox + base.x * gt.scale;
    const cy = gt.oy + base.y * gt.scale;
    const cropW = Math.round(240 * gt.scale);
    const cropH = Math.round(76 * gt.scale);
    const sx0 = Math.max(0, Math.min(W - cropW, Math.round(cx - cropW / 2)));
    const sy0 = Math.max(0, Math.min(H - cropH, Math.round(cy + 10 * gt.scale)));

    if (cropW > 8 && cropH > 8) {
      // Scale up to 448x160 (both multiples of 32 for DBNet) for crisp glyph detail
      const out = document.createElement('canvas');
      out.width = 448;
      out.height = 160;
      const ctx = out.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(stitchedCanvas, sx0, sy0, cropW, cropH, 0, 0, out.width, out.height);
      return out;
    }
  }

  if (hint?.thumbnailUrl) {
    const img = await loadImageFromSrc(hint.thumbnailUrl);
    const out = document.createElement('canvas');
    out.width = 448;
    out.height = 160;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, out.width, out.height);
    return out;
  }

  return null;
}

async function recognizeCanvasNameplate(
  sourceCanvas: HTMLCanvasElement,
  det: ort.InferenceSession,
  rec: ort.InferenceSession,
  dict: string[],
): Promise<string> {
  // 1. Run DBNet text detection
  const detInput = canvasToBgrTensor(sourceCanvas);
  const detOutputs = await det.run({ [det.inputNames[0]]: detInput });
  const detTensor = detOutputs[det.outputNames[0]];
  const probData = detTensor.data as Float32Array;

  let boxes = extractTextBoxesFromProbMap(
    probData,
    sourceCanvas.width,
    sourceCanvas.height,
    0.2,
  );

  // Fallback strip if DBNet finds no box (e.g. thin or low-contrast glow font)
  if (boxes.length === 0) {
    boxes = [
      {
        x: Math.round(sourceCanvas.width * 0.06),
        y: Math.round(sourceCanvas.height * 0.14),
        w: Math.round(sourceCanvas.width * 0.88),
        h: Math.round(sourceCanvas.height * 0.68),
      },
    ];
  }

  const lineResults: { text: string; confidence: number; area: number }[] = [];

  for (const box of boxes) {
    const targetH = 48;
    const targetW = Math.max(32, Math.round(box.w * (targetH / box.h)));
    const lineCanvas = document.createElement('canvas');
    lineCanvas.width = targetW;
    lineCanvas.height = targetH;
    const lCtx = lineCanvas.getContext('2d')!;
    lCtx.imageSmoothingEnabled = true;
    lCtx.imageSmoothingQuality = 'high';
    lCtx.drawImage(
      sourceCanvas,
      box.x,
      box.y,
      box.w,
      box.h,
      0,
      0,
      targetW,
      targetH,
    );

    const recInput = canvasToBgrTensor(lineCanvas);
    const recOutputs = await rec.run({ [rec.inputNames[0]]: recInput });
    const recTensor = recOutputs[rec.outputNames[0]];
    const { text, confidence } = decodeCtcOutput(recTensor, dict);
    const cleaned = cleanRecognizedTribeName(text);

    if (cleaned && confidence >= 0.45) {
      lineResults.push({
        text: cleaned,
        confidence,
        area: box.w * box.h,
      });
    }
  }

  if (lineResults.length === 0) return '';

  // Combine valid recognized lines (e.g. zone + tribe name) cleanly
  if (lineResults.length === 1) return lineResults[0].text;
  return lineResults.map((r) => r.text).join(' ');
}

export async function recognizeSingleTribeName(
  baseId: string,
  hint: DetectedTribeHint | undefined,
  stitchedCanvas: HTMLCanvasElement | null,
  gt: GridTransform,
): Promise<string> {
  const base = BASES.find((b) => b.id === baseId);
  if (!base) return '';

  const canvas = await buildNameplateCanvas(base, hint, stitchedCanvas, gt);
  if (!canvas) return '';

  const { det, rec, dict } = await ensureOcrSessions();
  return recognizeCanvasNameplate(canvas, det, rec, dict);
}

export async function recognizeAllTribeNames(
  hints: Record<string, DetectedTribeHint>,
  stitchedCanvas: HTMLCanvasElement | null,
  gt: GridTransform,
  onStep?: (done: number, total: number, baseId: string, name: string) => void,
): Promise<Record<string, string>> {
  const targets = BASES.filter(
    (b) => Boolean(stitchedCanvas) || Boolean(hints[b.id]?.thumbnailUrl),
  );
  if (targets.length === 0) return {};

  const { det, rec, dict } = await ensureOcrSessions();
  const results: Record<string, string> = {};

  for (let i = 0; i < targets.length; i++) {
    const base = targets[i];
    const canvas = await buildNameplateCanvas(base, hints[base.id], stitchedCanvas, gt);
    let name = '';
    if (canvas) {
      name = await recognizeCanvasNameplate(canvas, det, rec, dict);
    }
    if (name) {
      results[base.id] = name;
    }
    onStep?.(i + 1, targets.length, base.id, name);
  }

  return results;
}
