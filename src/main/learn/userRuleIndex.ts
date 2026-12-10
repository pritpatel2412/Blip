import { UserRule, UserRuleScope } from '../../shared/learn/types';
import {
  extractDomainFromUrl,
  extractDomainTokensFromTitle,
  normalizeAppKey,
  normalizeMatcher,
  normalizeSearchHaystack
} from '../../shared/learn/normalize';

const SCOPE_PRIORITY: Record<UserRuleScope, number> = {
  domain: 3,
  keyword: 2,
  app: 1
};

function compareRuleSpecificity(a: UserRule, b: UserRule): number {
  const scopeDiff = SCOPE_PRIORITY[b.scope] - SCOPE_PRIORITY[a.scope];
  if (scopeDiff !== 0) return scopeDiff;
  const lenDiff = b.matcher.length - a.matcher.length;
  if (lenDiff !== 0) return lenDiff;
  const timeDiff = b.createdAt - a.createdAt;
  if (timeDiff !== 0) return timeDiff;
  return b.id.localeCompare(a.id);
}

function matchDomainHostInMap(host: string, map: Map<string, UserRule>): UserRule | null {
  if (!host) return null;
  let candidate = host;
  // Walk host labels from most specific subdomain to parent domain (O(1) bounded by label count)
  for (let depth = 0; depth < 8 && candidate; depth++) {
    const hit = map.get(candidate);
    if (hit) return hit;
    const dot = candidate.indexOf('.');
    if (dot === -1) break;
    candidate = candidate.slice(dot + 1);
  }
  return null;
}

function hostMatchesDomainRule(host: string, normalizedDomainRule: string): boolean {
  if (!host || !normalizedDomainRule) return false;
  if (host === normalizedDomainRule) return true;
  return host.endsWith(`.${normalizedDomainRule}`);
}

/**
 * In-memory O(1)/O(k) lookup index for user rules:
 * - O(1) exact Map lookup for apps and domains (including bounded subdomain parent walk)
 * - O(k) plain substring match for keywords sorted longest/newest first
 */
export class UserRuleIndex {
  private appMap = new Map<string, UserRule>();
  private domainMap = new Map<string, UserRule>();
  private keywordList: UserRule[] = [];

  constructor(rules: UserRule[] = []) {
    this.rebuild(rules);
  }

  public size(): number {
    return this.appMap.size + this.domainMap.size + this.keywordList.length;
  }

  public rebuild(rules: UserRule[]): void {
    this.appMap.clear();
    this.domainMap.clear();
    this.keywordList = [];

    for (const r of rules) {
      const normalizedMatcher = normalizeMatcher(r.matcher, r.scope);
      if (!normalizedMatcher) continue;
      const entry: UserRule = { ...r, matcher: normalizedMatcher };

      if (entry.scope === 'app') {
        const existing = this.appMap.get(normalizedMatcher);
        if (!existing || compareRuleSpecificity(entry, existing) < 0) {
          this.appMap.set(normalizedMatcher, entry);
        }
      } else if (entry.scope === 'domain') {
        const existing = this.domainMap.get(normalizedMatcher);
        if (!existing || compareRuleSpecificity(entry, existing) < 0) {
          this.domainMap.set(normalizedMatcher, entry);
        }
      } else {
        this.keywordList.push(entry);
      }
    }

    this.keywordList.sort(compareRuleSpecificity);
  }

  /**
   * Resolves the highest-precedence matching UserRule across domain > keyword > app.
   */
  public lookup(app: string, title: string, url?: string): UserRule | null {
    // Fast empty guard
    if (this.domainMap.size === 0 && this.keywordList.length === 0 && this.appMap.size === 0) {
      return null;
    }

    // 1. Domain rules (URL first, then domain tokens extracted from window title)
    if (this.domainMap.size > 0) {
      const urlHost = extractDomainFromUrl(url);
      if (urlHost) {
        const urlHit = matchDomainHostInMap(urlHost, this.domainMap);
        if (urlHit) return urlHit;
      }

      if (title) {
        const titleHosts = extractDomainTokensFromTitle(title);
        let bestTitleHit: UserRule | null = null;
        for (let i = 0; i < titleHosts.length; i++) {
          const hit = matchDomainHostInMap(titleHosts[i], this.domainMap);
          if (hit && (!bestTitleHit || compareRuleSpecificity(hit, bestTitleHit) < 0)) {
            bestTitleHit = hit;
          }
        }
        if (bestTitleHit) return bestTitleHit;
      }
    }

    // 2. Keyword rules (plain substring check on normalized haystack, zero RegExp)
    if (this.keywordList.length > 0) {
      const haystack = normalizeSearchHaystack(app, title, url);
      for (let i = 0; i < this.keywordList.length; i++) {
        if (haystack.includes(this.keywordList[i].matcher)) {
          return this.keywordList[i];
        }
      }
    }

    // 3. App rules (exact O(1) lookup by normalized process basename)
    if (this.appMap.size > 0) {
      const cleanApp = normalizeAppKey(app);
      if (cleanApp) {
        const appHit = this.appMap.get(cleanApp);
        if (appHit) return appHit;
      }
    }

    return null;
  }
}

/**
 * Straight O(N) brute-force evaluator used in property tests to verify UserRuleIndex equivalence.
 */
export function lookupUserRuleBruteForce(
  rules: UserRule[],
  app: string,
  title: string,
  url?: string
): UserRule | null {
  if (!rules || rules.length === 0) return null;

  const cleanApp = normalizeAppKey(app);
  const urlHost = extractDomainFromUrl(url);
  const titleHosts = title ? extractDomainTokensFromTitle(title) : [];
  const haystack = normalizeSearchHaystack(app, title, url);

  let bestUrlDomainHit: UserRule | null = null;
  let bestNonUrlHit: UserRule | null = null;

  for (const r of rules) {
    const norm = normalizeMatcher(r.matcher, r.scope);
    if (!norm) continue;
    const candidate: UserRule = { ...r, matcher: norm };

    if (candidate.scope === 'domain') {
      if (urlHost && hostMatchesDomainRule(urlHost, norm)) {
        if (!bestUrlDomainHit || compareRuleSpecificity(candidate, bestUrlDomainHit) < 0) {
          bestUrlDomainHit = candidate;
        }
        continue;
      }
      if (!bestUrlDomainHit || !urlHost) {
        let matchesTitle = false;
        for (const h of titleHosts) {
          if (hostMatchesDomainRule(h, norm)) {
            matchesTitle = true;
            break;
          }
        }
        if (matchesTitle && (!bestNonUrlHit || compareRuleSpecificity(candidate, bestNonUrlHit) < 0)) {
          bestNonUrlHit = candidate;
        }
      }
    } else if (candidate.scope === 'keyword') {
      if (haystack.includes(norm)) {
        if (!bestNonUrlHit || compareRuleSpecificity(candidate, bestNonUrlHit) < 0) {
          bestNonUrlHit = candidate;
        }
      }
    } else if (candidate.scope === 'app') {
      if (cleanApp && cleanApp === norm) {
        if (!bestNonUrlHit || compareRuleSpecificity(candidate, bestNonUrlHit) < 0) {
          bestNonUrlHit = candidate;
        }
      }
    }
  }

  return bestUrlDomainHit || bestNonUrlHit;
}
