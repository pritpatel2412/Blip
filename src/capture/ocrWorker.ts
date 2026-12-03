import { createWorker, Worker } from 'tesseract.js';
import fs from 'fs';
import path from 'path';
import { logger } from '../main/logger';
import { perfEvent, isPerfEnabled } from '../main/perf/perfInstrument';

let ocrWorker: Worker | null = null;
let workerPromise: Promise<Worker> | null = null;
let workerIdleTimer: NodeJS.Timeout | null = null;
let lastOcrTime: number = 0;
let tessCachePath: string | undefined;
let workerFactoryForTest: (() => Promise<Pick<Worker, 'recognize' | 'terminate'>>) | null = null;

export function setOcrWorkerFactoryForTest(
  factory: (() => Promise<Pick<Worker, 'recognize' | 'terminate'>>) | null
): void {
  workerFactoryForTest = factory;
}

const WORKER_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // Unload after 15 min idle to keep RAM bounded

export function initOcr(userDataDir: string): void {
  const dir = path.join(userDataDir, 'tessdata');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  tessCachePath = dir;

  // Seed the cache with the bundled eng.traineddata.gz so OCR works offline
  // on the very first run even if langPath resolution fails (belt & suspenders).
  const bundled = resolveBundledTessdataDir();
  if (bundled) {
    const src = path.join(bundled, 'eng.traineddata.gz');
    const dest = path.join(dir, 'eng.traineddata.gz');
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
  try {
    const worker = await getWorker();
    const ret = await worker.recognize(imageBuffer);
    if (isPerfEnabled()) {
      perfEvent('ocr', Date.now() - ocrStart, ret.data.text?.length ? 'text' : 'no-text');
    }
    return ret.data.text?.replace(/\s+/g, ' ').trim().slice(0, 1500) || '';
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
