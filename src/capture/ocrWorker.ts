import { createWorker, Worker } from 'tesseract.js';
import fs from 'fs';
import path from 'path';
import { logger } from '../main/logger';

let ocrWorker: Worker | null = null;
let workerPromise: Promise<Worker> | null = null;
let workerIdleTimer: NodeJS.Timeout | null = null;
let lastOcrTime: number = 0;
let tessCachePath: string | undefined;

const WORKER_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // Unload after 15 min idle to keep RAM bounded

export function initOcr(userDataDir: string): void {
  const dir = path.join(userDataDir, 'tessdata');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  tessCachePath = dir;
}

async function getWorker(): Promise<Worker> {
  if (workerIdleTimer) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
  if (ocrWorker) return ocrWorker;
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      ...(tessCachePath ? { cachePath: tessCachePath } : {}),
      logger: () => {}
    })
      .then((w) => {
        ocrWorker = w;
        workerPromise = null;
        return w;
      })
      .catch((err) => {
        workerPromise = null;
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
  try {
    const worker = await getWorker();
    const ret = await worker.recognize(imageBuffer);
    armIdleTimeout();
    return ret.data.text?.replace(/\s+/g, ' ').trim().slice(0, 1500) || '';
  } catch (err) {
    logger.warn('[OCR] Recognition error:', err);
    return '';
  } finally {
    (imageBuffer as any) = null;
  }
}

export async function terminateOcr(): Promise<void> {
  if (workerIdleTimer) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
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
