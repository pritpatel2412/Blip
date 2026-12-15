export interface ConsentStoreEntry {
  capability: 'microphone' | 'webcam';
  keyName: string;
  startFileTime: bigint | number | string;
  stopFileTime: bigint | number | string;
  isPackaged: boolean;
}

export interface CallDetectionInput {
  app: string;
  title: string;
  enabled: boolean;
  consentEntries?: ConsentStoreEntry[] | null;
  consentReadFailed?: boolean;
  nowMs?: number;
}

export interface CallDetectionResult {
  inCall: boolean;
  source: 'consent-store' | 'title-heuristic' | 'disabled' | 'none';
  matchedApp?: string;
}

const FILETIME_EPOCH_DIFF_MS = 11644473600000n;
const MAX_ACTIVE_AGE_TICKS = BigInt(16 * 3600 * 1000) * 10_000n;
const MAX_CLOCK_SKEW_TICKS = BigInt(5 * 60 * 1000) * 10_000n;

const IGNORED_CONSENT_APPS = new Set([
  'windows.immersivecontrolpanel',
  'microsoft.screensketch',
  'lockapp',
  'logonui',
  'consent',
  'searchhost',
  'shellexperiencehost',
  'blip'
]);

const KNOWN_CALL_APPS = [
  'zoom',
  'teams',
  'ms-teams',
  'msteams',
  'webex',
  'ciscowebex',
  'slack',
  'discord',
  'skype',
  'chime',
  'ringcentral',
  'gotomeeting',
  'loom',
  'facetime',
  'whatsapp',
  'telegram',
  'signal',
  'windowssoundrecorder',
  'soundrecorder',
  'chrome',
  'msedge',
  'brave',
  'firefox',
  'opera',
  'vivaldi',
  'arc'
];

export function dateMsToFileTime(nowMs: number = Date.now()): bigint {
  const safeMs = BigInt(Math.max(0, Math.floor(nowMs)));
  return (safeMs + FILETIME_EPOCH_DIFF_MS) * 10_000n;
}

function parseFileTime(raw: bigint | number | string | null | undefined): bigint | null {
  if (typeof raw === 'bigint') return raw >= 0n ? raw : null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return BigInt(Math.trunc(raw));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    try {
      return BigInt(trimmed);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Extracts normalized executable/package identifier from packaged PFN or NonPackaged `#`-separated registry leaf.
 */
export function normalizeConsentLeafApp(keyName: string): string {
  const raw = String(keyName || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.includes('#')) {
    const lastSeg = raw.split('#').pop() || raw;
    return lastSeg.replace(/\.exe$/i, '').trim();
  }
  const underscoreIdx = raw.indexOf('_');
  const pkgBase = underscoreIdx > 0 ? raw.slice(0, underscoreIdx) : raw;
  return pkgBase.replace(/^microsoft\./, '').trim();
}

function normalizeForegroundApp(app: string): string {
  return String(app || '')
    .trim()
    .toLowerCase()
    .replace(/\.exe$/i, '')
    .trim();
}

export function hasCallWindowHeuristic(app: string, title: string): boolean {
  const cleanApp = normalizeForegroundApp(app);
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle && !cleanApp) return false;

  const lowerTitle = cleanTitle.toLowerCase();

  // Window title markers across browsers & native desktop call clients
  if (
    lowerTitle.includes('meet - ') ||
    lowerTitle.includes('google meet') ||
    lowerTitle.includes('zoom meeting') ||
    lowerTitle.includes('zoom workplace') ||
    lowerTitle.includes('| microsoft teams') ||
    lowerTitle.includes('microsoft teams call') ||
    lowerTitle.includes('huddle -') ||
    lowerTitle.includes('| huddle') ||
    lowerTitle.includes('cisco webex meeting')
  ) {
    return true;
  }

  // Dedicated video conferencing client active foreground window
  if (
    (cleanApp === 'zoom' || cleanApp === 'ciscowebex' || cleanApp === 'webex' || cleanApp === 'ms-teams' || cleanApp === 'msteams') &&
    (lowerTitle.includes('meeting') || lowerTitle.includes('call') || lowerTitle.includes('teams') || lowerTitle.includes('zoom'))
  ) {
    return true;
  }

  return false;
}

/**
 * Evaluates active call state from Windows ConsentStore microphone/webcam entries
 * plus safe window-title fallback heuristics. Fails closed to `{ inCall: false }` on error or disabled toggle.
 */
export function detectActiveCall(input: CallDetectionInput): CallDetectionResult {
  if (!input.enabled) {
    return { inCall: false, source: 'disabled' };
  }

  const fgApp = normalizeForegroundApp(input.app);
  const nowFt = dateMsToFileTime(input.nowMs ?? Date.now());

  if (!input.consentReadFailed && Array.isArray(input.consentEntries)) {
    for (const entry of input.consentEntries) {
      const startFt = parseFileTime(entry.startFileTime);
      const stopFt = parseFileTime(entry.stopFileTime);
      if (startFt === null || stopFt === null) continue;
      if (startFt <= 0n || stopFt !== 0n) continue;

      // Guard against stale registry crash artifacts where Windows never wrote LastUsedTimeStop
      if (startFt > nowFt + MAX_CLOCK_SKEW_TICKS) continue;
      if (nowFt > startFt && nowFt - startFt > MAX_ACTIVE_AGE_TICKS) continue;

      const leafRaw = normalizeConsentLeafApp(entry.keyName);
      if (!leafRaw || IGNORED_CONSENT_APPS.has(leafRaw)) continue;

      const isKnownCallClient = KNOWN_CALL_APPS.some((k) => leafRaw === k || leafRaw.includes(k));
      const matchesForeground = Boolean(fgApp && (leafRaw === fgApp || fgApp.includes(leafRaw) || leafRaw.includes(fgApp)));

      if (isKnownCallClient || matchesForeground) {
        return {
          inCall: true,
          source: 'consent-store',
          matchedApp: leafRaw
        };
      }
    }
  }

  if (hasCallWindowHeuristic(input.app, input.title)) {
    return {
      inCall: true,
      source: 'title-heuristic',
      matchedApp: fgApp || 'call'
    };
  }

  return { inCall: false, source: 'none' };
}
