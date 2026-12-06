import { createWorker, Worker } from 'tesseract.js';
import fs from 'fs';
import path from 'path';
import { logger } from '../main/logger';
import { perfEvent, isPerfEnabled } from '../main/perf/perfInstrument';
import { runWinRtOcrBuffer } from './activeWin';

let ocrWorker: Worker | null = null;
let workerPromise: Promise<Worker> | null = null;
let workerIdleTimer: NodeJS.Timeout | null = null;
let lastOcrTime: number = 0;
let tessCachePath: string | undefined;
let tessCacheSeeded = false;
let workerFactoryForTest: (() => Promise<Pick<Worker, 'recognize' | 'terminate'>>) | null = null;

export function setOcrWorkerFactoryForTest(
  factory: (() => Promise<Pick<Worker, 'recognize' | 'terminate'>>) | null
): void {
  workerFactoryForTest = factory;
}

const WORKER_IDLE_TIMEOUT_MS = 3 * 60 * 1000; // Unload fallback Tesseract WASM after 3 min idle to free RAM

export function isOcrReady(minIntervalSec: number = 30, now: number = Date.now()): boolean {
  return now - lastOcrTime >= minIntervalSec * 1000;
}

export function markOcrRun(now: number = Date.now()): void {
  lastOcrTime = now;
}

export function initOcr(userDataDir: string): void {
  tessCachePath = path.join(userDataDir, 'tessdata');
  tessCacheSeeded = false;
}

function ensureTessCacheSeeded(): void {
  if (tessCacheSeeded || !tessCachePath) return;
  tessCacheSeeded = true;
  if (!fs.existsSync(tessCachePath)) {
    fs.mkdirSync(tessCachePath, { recursive: true });
  }

  // Seed the cache lazily when Tesseract first activates so Windows startup avoids a 2.9MB copy.
  const bundled = resolveBundledTessdataDir();
  if (bundled) {
    const src = path.join(bundled, 'eng.traineddata.gz');
    const dest = path.join(tessCachePath, 'eng.traineddata.gz');
    try {
      if (!fs.existsSync(dest)) {
        fs.copyFileSync(src, dest);
        logger.info('[OCR] Seeded tessdata cache from bundled eng.traineddata.gz');
      }
    } catch (err) {
      logger.debug('[OCR] Tessdata seed copy failed (langPath fallback still applies):', err);
    }
  }
}

// Resolve the bundled eng.traineddata.gz so OCR works fully offline on first run.
// Without this, tesseract.js would fetch traineddata from a CDN on the first OCR job.
// NOTE: prefer app.asar.unpacked — tesseract's worker thread uses raw Node fs
// and cannot read files inside an asar archive.
function resolveBundledTessdataDir(): string | undefined {
  try {
    const candidate = path.join(__dirname, '../../assets/tessdata');
    const engGz = path.join(candidate, 'eng.traineddata.gz');
    const unpacked = engGz.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) return path.dirname(unpacked);
    if (fs.existsSync(engGz)) return candidate;
  } catch (err) {
    logger.debug('[OCR] Bundled tessdata resolution failed:', err);
  }
  return undefined;
}

async function getWorker(): Promise<Pick<Worker, 'recognize' | 'terminate'>> {
  if (workerIdleTimer) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
  if (ocrWorker) return ocrWorker;
  if (!workerPromise) {
    if (!workerFactoryForTest) {
      ensureTessCacheSeeded();
    }
    const bundledLangPath = resolveBundledTessdataDir();
    const createPromise = workerFactoryForTest
      ? workerFactoryForTest()
      : createWorker('eng', 1, {
          ...(tessCachePath ? { cachePath: tessCachePath } : {}),
          ...(bundledLangPath ? { langPath: bundledLangPath } : {}),
          logger: () => {}
        });
    workerPromise = Promise.resolve(createPromise as Promise<Worker>)
      .then((w) => {
        ocrWorker = w;
        workerPromise = null;
        return w;
      })
      .catch((err) => {
        workerPromise = null;
        ocrWorker = null;
        throw err;
      });
  }
  return workerPromise;
}

function armIdleTimeout() {
  if (workerIdleTimer) clearTimeout(workerIdleTimer);
  workerIdleTimer = setTimeout(() => {
    void terminateOcr();
  }, WORKER_IDLE_TIMEOUT_MS);
  if (workerIdleTimer.unref) workerIdleTimer.unref();
}

export async function runOcr(imageBuffer: Buffer, minIntervalSec: number = 30): Promise<string> {
  const now = Date.now();
  if (now - lastOcrTime < minIntervalSec * 1000) {
    return '';
  }

  lastOcrTime = now;
  const ocrStart = isPerfEnabled() ? Date.now() : 0;

  // Prefer native Windows WinRT OCR (~60ms, zero Browser WASM heap) unless overridden or mocked for test
  if (
    process.platform === 'win32' &&
    !workerFactoryForTest &&
    process.env.BLIP_OCR_ENGINE !== 'tesseract'
  ) {
    const nativeText = await runWinRtOcrBuffer(imageBuffer);
    if (nativeText !== null) {
      const cleaned = nativeText.replace(/\s+/g, ' ').trim().slice(0, 1500);
      if (isPerfEnabled()) {
        perfEvent('ocr', Date.now() - ocrStart, cleaned.length ? 'winrt-text' : 'winrt-no-text');
      }
      return cleaned;
    }
  }

  try {
    const worker = await getWorker();
    const ret = await worker.recognize(imageBuffer);
    const cleaned = ret.data.text?.replace(/\s+/g, ' ').trim().slice(0, 1500) || '';
    if (isPerfEnabled()) {
      perfEvent('ocr', Date.now() - ocrStart, cleaned.length ? 'text' : 'no-text');
    }
    return cleaned;
  } catch (err) {
    logger.warn('[OCR] Recognition error; resetting worker:', err);
    if (isPerfEnabled()) {
      perfEvent('ocr-error', Date.now() - ocrStart, String(err).slice(0, 60));
    }
    await terminateOcr();
    return '';
  } finally {
    (imageBuffer as any) = null;
    if (ocrWorker) {
      armIdleTimeout();
    }
  }
}

export async function terminateOcr(): Promise<void> {
  if (workerIdleTimer) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
  workerPromise = null;
  if (ocrWorker) {
    const w = ocrWorker;
    ocrWorker = null;
    try {
      await w.terminate();
    } catch (err) {
      logger.debug('[OCR] Worker terminate notice:', err);
    }
  }
}
