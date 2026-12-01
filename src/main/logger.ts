import fs from 'fs';
import path from 'path';

class SafeLogger {
  private logPath: string = '';
  private maxBytes = 2 * 1024 * 1024; // 2MB rotation

  init(logDir: string) {
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    this.logPath = path.join(logDir, 'pet-app.log');
  }

  log(level: 'INFO' | 'WARN' | 'ERROR', message: string, meta?: any) {
    const timestamp = new Date().toISOString();
    // Strictly strip any long text or OCR snippets from logs
    let safeMeta = '';
    if (meta) {
      if (meta instanceof Error) {
        safeMeta = ` | ${meta.message}\n${meta.stack || ''}`;
      } else if (typeof meta === 'object') {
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
    try {
      if (this.logPath) {
        this.rotateIfNeeded();
        fs.appendFileSync(this.logPath, line);
      }
    } catch {
      // Ignore disk log failure
    }
    if (level === 'ERROR') {
      console.error(line.trim());
    } else {
      console.log(line.trim());
    }
  }

  private rotateIfNeeded() {
    try {
      if (fs.existsSync(this.logPath)) {
        const stats = fs.statSync(this.logPath);
        if (stats.size > this.maxBytes) {
          const oldPath = this.logPath + '.old';
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
          fs.renameSync(this.logPath, oldPath);
        }
      }
    } catch {
      // Ignore
    }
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
