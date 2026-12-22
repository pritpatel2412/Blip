import fs from 'fs';
import path from 'path';
import { readProductEnv } from './migration';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

class SafeLogger {
  private logPath: string = '';
  private maxBytes = 2 * 1024 * 1024; // 2MB rotation
  private currentBytes = 0;

  init(logDir: string) {
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    this.logPath = path.join(logDir, 'blip-app.log');
    try {
      this.currentBytes = fs.existsSync(this.logPath) ? fs.statSync(this.logPath).size : 0;
    } catch {
      this.currentBytes = 0;
    }
  }

  log(level: LogLevel, message: string, meta?: any) {
    const timestamp = new Date().toISOString();
    let safeMeta = '';
    if (meta !== undefined) {
      if (meta instanceof Error) {
        safeMeta = ` | ${(meta.stack || meta.message).slice(0, 1000)}`;
      } else if (typeof meta === 'object' && meta !== null) {
        const copy = { ...meta };
        delete copy.ocr_snippet;
        delete copy.thumbnail;
        delete copy.image;
        safeMeta = ` | ${JSON.stringify(copy).slice(0, 300)}`;
      } else {
        safeMeta = ` | ${String(meta).slice(0, 200)}`;
      }
    }

    const line = `[${timestamp}] [${level}] ${message}${safeMeta}\n`;
    if (this.logPath) {
      try {
        this.rotateIfNeeded();
        fs.appendFileSync(this.logPath, line);
        this.currentBytes += Buffer.byteLength(line);
      } catch {
        // Ignore file write error if disk is temporarily busy
      }
    }

    if (level === 'ERROR') {
      console.error(line.trim());
    } else if (level === 'WARN') {
      console.warn(line.trim());
    } else if (level !== 'DEBUG' || readProductEnv('DEBUG') === '1') {
      console.log(line.trim());
    }
  }

  private rotateIfNeeded() {
    if (this.currentBytes <= this.maxBytes) return;
    try {
      const oldPath = this.logPath + '.old';
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      if (fs.existsSync(this.logPath)) fs.renameSync(this.logPath, oldPath);
      this.currentBytes = 0;
    } catch {
      // Best-effort rotation
    }
  }

  getLogPath(): string {
    return this.logPath;
  }

  debug(msg: string, meta?: any) {
    this.log('DEBUG', msg, meta);
  }

  info(msg: string, meta?: any) {
    this.log('INFO', msg, meta);
  }

  warn(msg: string, meta?: any) {
    this.log('WARN', msg, meta);
  }

  error(msg: string, meta?: any) {
    this.log('ERROR', msg, meta);
  }
}

export const logger = new SafeLogger();
