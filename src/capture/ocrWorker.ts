import { createWorker, Worker } from 'tesseract.js';
import fs from 'fs';
import path from 'path';

let lastOcrTime: number = 0;
let tessCachePath: string | undefined;

export function initOcr(userDataDir: string): void {
  const dir = path.join(userDataDir, 'tessdata');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  tessCachePath = dir;
}

export async function runOcr(imageBuffer: Buffer, minIntervalSec: number = 30): Promise<string> {
  const now = Date.now();
  if (now - lastOcrTime < minIntervalSec * 1000) {
    return '';
  }

  let worker: Worker | null = null;
  lastOcrTime = now;

  try {
    worker = await createWorker('eng', 1, {
      ...(tessCachePath ? { cachePath: tessCachePath } : {}),
      logger: () => {} // Suppress noisy console output
    });

    const ret = await worker.recognize(imageBuffer);
    const rawText = ret.data.text || '';

    // Keep only the first ~1500 characters of text
    return rawText.replace(/\s+/g, ' ').trim().slice(0, 1500);
  } catch (err) {
    console.warn('[OCR] Recognition error:', err);
    return '';
  } finally {
    // Unload OCR worker immediately after job to keep RAM < 400 MB
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore
      }
      worker = null;
    }
    (imageBuffer as any) = null;
  }
}

export async function terminateOcr(): Promise<void> {
  // Workers are terminated immediately after each OCR job
}
