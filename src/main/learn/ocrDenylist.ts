import denylistJson from '../../shared/learn/denylist.json';
import {
  extractDomainFromUrl,
  extractDomainTokensFromTitle,
  normalizeAppKey,
  sanitizePlainText
} from '../../shared/learn/normalize';
import { MATCHER_MAX_LEN, OcrDenylistConfig } from '../../shared/learn/types';
import { learnStore } from './learnStore';

export interface DenylistGroup {
  id: 'messaging' | 'email' | 'hr_finance';
  label: string;
  items: readonly string[];
}

export const DEFAULT_DENYLIST_GROUPS: readonly DenylistGroup[] = [
  { id: 'messaging', label: 'Messaging', items: denylistJson.messaging },
  { id: 'email', label: 'Email', items: denylistJson.email },
  { id: 'hr_finance', label: 'HR & Finance', items: denylistJson.hr_finance }
];

export const ALL_DEFAULT_DENYLIST_ENTRIES: readonly string[] = [
  ...denylistJson.messaging,
  ...denylistJson.email,
  ...denylistJson.hr_finance
];

export function normalizeDenylistEntry(raw: string): string {
  const clean = sanitizePlainText(raw).replace(/<[^>]{0,64}>/g, '').replace(/[<>]/g, '').toLowerCase();
  if (!clean) return '';
  let trimmed = clean.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').trim();
  if (trimmed.endsWith('.exe')) {
    trimmed = trimmed.slice(0, -4).trim();
  }
  return trimmed.slice(0, MATCHER_MAX_LEN);
}

interface CompiledDenylistCache {
  signature: string;
  exeSet: Set<string>;
  domainSet: Set<string>;
}

let cached: CompiledDenylistCache | null = null;

function buildDenylistSets(config: OcrDenylistConfig): CompiledDenylistCache {
  const disabledSet = new Set(
    (config.disabledDefaults || []).map(normalizeDenylistEntry).filter(Boolean)
  );
  const signature = `${Array.from(disabledSet).sort().join(',')}::${(config.customApps || [])
    .map(normalizeDenylistEntry)
    .filter(Boolean)
    .sort()
    .join(',')}`;

  if (cached && cached.signature === signature) {
    return cached;
  }

  const exeSet = new Set<string>();
  const domainSet = new Set<string>();

  const addEntry = (entry: string) => {
    const norm = normalizeDenylistEntry(entry);
    if (!norm) return;
    if (norm.includes('.')) {
      domainSet.add(norm);
    } else {
      exeSet.add(norm);
    }
  };

  for (const def of ALL_DEFAULT_DENYLIST_ENTRIES) {
    const norm = normalizeDenylistEntry(def);
    if (norm && !disabledSet.has(norm)) {
      addEntry(norm);
    }
  }
  for (const custom of config.customApps || []) {
    addEntry(custom);
  }

  cached = { signature, exeSet, domainSet };
  return cached;
}

/**
 * Checks in O(1)/O(d) whether screenshot capture + OCR must be skipped for a window
 * while still allowing metadata-only app/title logging & rule classification.
 */
export function isOcrDenylisted(
  app: string,
  title: string,
  url?: string,
  configOverride?: OcrDenylistConfig,
  enabledOverride?: boolean
): boolean {
  const enabled = enabledOverride !== undefined ? enabledOverride : learnStore.isFeatureEnabled('ocrDenylist');
  if (!enabled) return false;

  const config = configOverride ?? learnStore.getLearnSettings().ocrDenylist;
  const sets = buildDenylistSets(config);

  const normApp = normalizeDenylistEntry(normalizeAppKey(app));
  if (normApp && sets.exeSet.has(normApp)) {
    return true;
  }

  const domain = extractDomainFromUrl(url) || extractDomainTokensFromTitle(title)[0] || '';
  if (domain) {
    if (sets.domainSet.has(domain)) return true;
    for (const d of sets.domainSet) {
      if (domain.endsWith(`.${d}`)) return true;
    }
  }

  const lowerTitle = sanitizePlainText(title).toLowerCase();
  if (lowerTitle) {
    for (const d of sets.domainSet) {
      if (lowerTitle.includes(d)) return true;
    }
  }

  return false;
}

export function resetOcrDenylistCache(): void {
  cached = null;
}
