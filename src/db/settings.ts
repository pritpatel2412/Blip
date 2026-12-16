import { getDb, onDataWipe } from './database';
import { AppSettings } from '../shared/types';
import { logger } from '../main/logger';
import { isNonChatGroqModel } from '../main/llm/groq';

function getSafeStorage() {
  try {
    const electron = require('electron');
    return electron?.safeStorage || null;
  } catch {
    return null;
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  captureIntervalSec: 5,
  idleThresholdSec: 60,
  ocrMinIntervalSec: 30,
  driftThresholdMin: 10,
  nudgeMinIntervalMin: 20,
  maxNudgesPerDay: 6,
  summaryTime: '22:00',
  blocklist: [
    '1password',
    'bitwarden',
    'keepass',
    'lastpass',
    'dashlane',
    'bank',
    'banking',
    'chase',
    'wells fargo',
    'hdfc',
    'icici',
    'sbi',
    'incognito',
    'inprivate',
    'private browsing'
  ],
  titlesOnlyMode: false,
  classifyModel: 'llama-3.1-8b-instant',
  summaryModel: 'llama-3.3-70b-versatile',
  provider: 'groq',
  providerOrder: ['groq', 'gemini', 'null'],
  dailyRequestLimit: 1000,
  hasConsented: false,
  petId: 'cat',
  petName: 'Mochi',
  pauseHotkey: 'Ctrl+Alt+P',
  launchAtLogin: false,
  autoCheckUpdates: true,
  callAwareness: true,
  batteryAware: true,
  language: 'en',
  yearInBlips: {
    enabled: true,
    streakThresholdMin: 30,
    shownStreakMilestones: []
  }
};

let settingsCache: AppSettings | null = null;
const apiKeyCache: Partial<Record<'groq' | 'gemini', string>> = {};

export function clearSettingsCache(): void {
  settingsCache = null;
  delete apiKeyCache.groq;
  delete apiKeyCache.gemini;
}

onDataWipe(clearSettingsCache);

export function getSettings(): AppSettings {
  if (settingsCache) return settingsCache;

  const db = getDb();
  const row = db.prepare<{ value: string }>('SELECT value FROM settings WHERE key = ?').get('app_settings');
  if (!row) {
    const defaults: AppSettings = { ...DEFAULT_SETTINGS, blocklist: [...DEFAULT_SETTINGS.blocklist] };
    db.prepare(`
      INSERT INTO settings (key, value) VALUES ('app_settings', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(JSON.stringify(defaults));
    settingsCache = defaults;
    return defaults;
  }
  try {
    const parsed = JSON.parse(row.value);
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...parsed };
    merged.callAwareness = parsed?.callAwareness !== false;
    merged.batteryAware = parsed?.batteryAware !== false;
    merged.yearInBlips = {
      enabled: parsed?.yearInBlips?.enabled !== false,
      streakThresholdMin: Math.max(5, Math.min(240, Math.round(Number(parsed?.yearInBlips?.streakThresholdMin ?? 30)))),
      shownStreakMilestones: Array.isArray(parsed?.yearInBlips?.shownStreakMilestones)
        ? parsed.yearInBlips.shownStreakMilestones.map(Number).filter(Number.isFinite).slice(0, 10)
        : []
    };
    if (!Array.isArray(merged.providerOrder) || merged.providerOrder.length === 0) {
      merged.providerOrder = [merged.provider, 'gemini', 'null'].filter(
        (v, i, arr) => arr.indexOf(v) === i
      ) as AppSettings['providerOrder'];
    }
    // Heal invalid or non-chat Groq models (e.g., prompt-guard/whisper) persisted by older builds
    if (merged.provider === 'groq' || merged.providerOrder.includes('groq')) {
      if (!merged.classifyModel || isNonChatGroqModel(merged.classifyModel)) {
        merged.classifyModel = DEFAULT_SETTINGS.classifyModel;
      }
      if (!merged.summaryModel || isNonChatGroqModel(merged.summaryModel)) {
        merged.summaryModel = DEFAULT_SETTINGS.summaryModel;
      }
    }
    settingsCache = merged;
    return merged;
  } catch (err) {
    logger.warn('[Settings] Failed to parse saved settings JSON; using defaults:', err);
    settingsCache = { ...DEFAULT_SETTINGS };
    return settingsCache;
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const updated: AppSettings = { ...current, ...partial };
  if (partial.yearInBlips) {
    const prevYb = current.yearInBlips || DEFAULT_SETTINGS.yearInBlips!;
    const rawThreshold = partial.yearInBlips.streakThresholdMin ?? prevYb.streakThresholdMin;
    const rawMilestones = partial.yearInBlips.shownStreakMilestones ?? prevYb.shownStreakMilestones;
    updated.yearInBlips = {
      enabled: partial.yearInBlips.enabled ?? prevYb.enabled,
      streakThresholdMin: Math.max(5, Math.min(240, Math.round(Number(rawThreshold) || 30))),
      shownStreakMilestones: Array.isArray(rawMilestones)
        ? Array.from(new Set(rawMilestones.map(Number).filter(Number.isFinite))).slice(0, 10)
        : []
    };
  }
  if (Array.isArray(partial.blocklist)) {
    updated.blocklist = partial.blocklist
      .map((s) => String(s).replace(/[\u2013\u2014]/g, '-').trim().toLowerCase())
      .filter(Boolean);
  }
  if (partial.providerOrder && partial.providerOrder.length > 0) {
    updated.provider = partial.providerOrder[0];
  } else if (partial.provider && !partial.providerOrder) {
    const rest = updated.providerOrder.filter((p) => p !== partial.provider);
    updated.providerOrder = [partial.provider, ...rest];
  }

  const db = getDb();
  db.prepare(`
    INSERT INTO settings (key, value) VALUES ('app_settings', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(JSON.stringify(updated));
  settingsCache = updated;
  return updated;
}

export function setApiKey(provider: 'groq' | 'gemini', key: string): void {
  const db = getDb();
  const trimmed = key.trim();
  if (!trimmed) {
    db.prepare('DELETE FROM settings WHERE key = ?').run(`api_key_${provider}`);
    apiKeyCache[provider] = '';
    return;
  }

  const safeStorage = getSafeStorage();
  let valueToStore: string;
  if (safeStorage && safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(trimmed);
    valueToStore = 'enc:' + encrypted.toString('base64');
  } else if (process.versions?.electron) {
    throw new Error('Electron safeStorage encryption is unavailable; refusing to store API key in plain text.');
  } else {
    valueToStore = 'test-b64:' + Buffer.from(trimmed, 'utf-8').toString('base64');
  }

  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(`api_key_${provider}`, valueToStore);
  apiKeyCache[provider] = trimmed;
}

export function getApiKey(provider: 'groq' | 'gemini'): string {
  if (apiKeyCache[provider] !== undefined) {
    return apiKeyCache[provider]!;
  }

  const db = getDb();
  const row = db.prepare<{ value: string }>('SELECT value FROM settings WHERE key = ?').get(`api_key_${provider}`);
  if (!row || !row.value) {
    apiKeyCache[provider] = '';
    return '';
  }

  const raw = row.value;
  const safeStorage = getSafeStorage();
  try {
    let decoded = '';
    if (raw.startsWith('enc:')) {
      const buffer = Buffer.from(raw.slice(4), 'base64');
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        decoded = safeStorage.decryptString(buffer);
      }
    } else if (raw.startsWith('test-b64:') && !process.versions?.electron) {
      decoded = Buffer.from(raw.slice(9), 'utf-8').toString('utf-8');
    }
    apiKeyCache[provider] = decoded;
    return decoded;
  } catch (err) {
    logger.warn(`[Settings] Failed to decrypt ${provider} API key:`, err);
    return '';
  }
}

export function hasApiKey(provider: 'groq' | 'gemini'): boolean {
  return getApiKey(provider).length > 0;
}
