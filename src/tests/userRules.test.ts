import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { initDatabase, closeDatabase, getDb, wipeAllUserData } from '../db/database';
import { clearSettingsCache } from '../db/settings';
import { Classifier } from '../classify/classifier';
import { GoalManager } from '../goals/goalManager';
import { normalizeMatcher } from '../shared/learn/normalize';
import { USER_RULES_CAP, UserRule, UserRuleScope } from '../shared/learn/types';
import { UserRuleIndex, lookupUserRuleBruteForce } from '../main/learn/userRuleIndex';
import { learnStore } from '../main/learn/learnStore';

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Phase 1 — UserRules Engine, Precedence, Normalization, Cap, Batching & Benchmark', () => {
  let tmpDir: string;
  let dbPath: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-p1-rules-'));
    dbPath = path.join(tmpDir, 'blip.db');
    clearSettingsCache();
    learnStore.resetInMemory();
    await initDatabase(dbPath);
  });

  after(async () => {
    learnStore.flushHitsNow();
    closeDatabase();
    clearSettingsCache();
    learnStore.resetInMemory();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await wipeAllUserData();
    clearSettingsCache();
    learnStore.resetInMemory();
  });

  it('normalizes matchers consistently and safely handles hostile strings', () => {
    assert.equal(normalizeMatcher('   WWW.GitHub.COM/prit/Blip  ', 'domain'), 'github.com');
    assert.equal(normalizeMatcher('  https://www.docs.rs/tokio/latest ', 'domain'), 'docs.rs');
    assert.equal(normalizeMatcher('   www.Code.EXE  ', 'app'), 'code');
    assert.equal(normalizeMatcher('   www.Pull   Request\t\nReview  ', 'keyword'), 'pull request review');

    // Control chars stripped & length capped at 60
    const hostile = `\u0000\u0007  www.Evil\r\n<script>alert(1)</script>${'x'.repeat(120)}  `;
    const norm = normalizeMatcher(hostile, 'keyword');
    assert.ok(!/[\u0000-\u001F\u007F]/.test(norm));
    assert.ok(norm.length <= 60);

    // Regex DoS bombs are treated strictly as plain literal substrings
    const redos = '(a+)+$';
    learnStore.upsertRule({ scope: 'keyword', matcher: redos, verdict: 'on-goal' }, 1000);
    const t0 = performance.now();
    const miss = learnStore.lookupRule('chrome.exe', `${'a'.repeat(500)}!`);
    const hit = learnStore.lookupRule('chrome.exe', `notes about ${redos}`);
    const elapsedMs = performance.now() - t0;
    assert.equal(miss, null);
    assert.ok(hit && hit.matcher === redos);
    assert.ok(elapsedMs < 5, `Hostile lookup should stay trivial; took ${elapsedMs}ms`);
  });

  it('enforces exact precedence: user rule > rules.json > classification_cache > LLM fallback', async () => {
    const classifier = new Classifier();
    const goalManager = new GoalManager();
    goalManager.addGoal('Build API', ['coding'], []);

    // Baseline rules.json maps youtube.com -> entertainment (drift for coding) and Code.exe -> coding (on-goal)
    assert.equal(classifier.quickClassify('chrome.exe', 'Lo-fi Mix - YouTube', 'https://youtube.com/watch?v=1').category, 'entertainment');
    assert.equal(classifier.quickClassify('Code.exe', 'index.ts').category, 'coding');

    // Seed classification_cache for an unknown site
    classifier.saveToCache('chrome.exe', 'Acme Eng Portal', 'admin', 'admin: portal', 0.9);
    assert.equal(classifier.quickClassify('chrome.exe', 'Acme Eng Portal').source, 'cache');

    // Add user rules overriding all 3 layers (rules.json, cache, fallback)
    const r1 = learnStore.upsertRule({ scope: 'domain', matcher: 'youtube.com', verdict: 'on-goal' }, 1000);
    const r2 = learnStore.upsertRule({ scope: 'keyword', matcher: 'acme eng portal', verdict: 'on-goal' }, 1001);
    const r3 = learnStore.upsertRule({ scope: 'app', matcher: 'code', verdict: 'drift' }, 1002);
    assert.ok(r1.ok && r2.ok && r3.ok);

    const ytRes = classifier.quickClassify('chrome.exe', 'Lo-fi Mix - YouTube', 'https://youtube.com/watch?v=1', 2000);
    assert.equal(ytRes.source, 'user-rule');
    assert.equal(ytRes.userVerdict, 'on-goal');

    const cacheOverridden = classifier.quickClassify('chrome.exe', 'Acme Eng Portal', undefined, 2001);
    assert.equal(cacheOverridden.source, 'user-rule');
    assert.equal(cacheOverridden.userVerdict, 'on-goal');

    const codeOverridden = classifier.quickClassify('Code.exe', 'index.ts', undefined, 2002);
    assert.equal(codeOverridden.source, 'user-rule');
    assert.equal(codeOverridden.userVerdict, 'drift');
    assert.equal(
      goalManager.isSegmentOnGoal({
        start_ts: 1,
        end_ts: 5000,
        app: 'Code.exe',
        title: 'index.ts',
        category: codeOverridden.category,
        label: codeOverridden.label,
        ocr_snippet: ''
      }),
      false
    );

    // Master switch off -> exact fallback to v1.0.6 rules.json/cache behavior
    learnStore.saveLearnSettings({ masterEnabled: false });
    const legacyYt = classifier.quickClassify('chrome.exe', 'Lo-fi Mix - YouTube', 'https://youtube.com/watch?v=1', 3000);
    assert.equal(legacyYt.source, 'rule');
    assert.equal(legacyYt.category, 'entertainment');
  });

  it('prevents processUnknownBatch from sending user-ruled segments to LLM and updates cache version on edits', async () => {
    const db = getDb();
    const now = Date.now();
    db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(now - 5000, now, 'chrome.exe', 'Custom Portal - internal.example.org', 'browsing-unknown', 'unknown', '');

    const v0 = learnStore.getCacheVersion();
    learnStore.upsertRule({ scope: 'domain', matcher: 'internal.example.org', verdict: 'on-goal' }, now);
    const v1 = learnStore.getCacheVersion();
    assert.ok(v1 > v0, 'upsert should bump cacheVersion');

    const classifier = new Classifier();
    await classifier.processUnknownBatch();
    const updatedRow = db.prepare<{ category: string }>('SELECT category FROM segments LIMIT 1').get();
    assert.notEqual(updatedRow?.category, 'browsing-unknown');

    learnStore.updateRuleVerdict(learnStore.getRulesState().rules[0].id, 'drift');
    assert.ok(learnStore.getCacheVersion() > v1, 'verdict edit bumps cacheVersion');
    const beforeDel = learnStore.getCacheVersion();
    learnStore.deleteRule(learnStore.getRulesState().rules[0].id);
    assert.ok(learnStore.getCacheVersion() > beforeDel, 'delete bumps cacheVersion');
  });

  it('caps stored rules cleanly at 300 with friendly refusal and never drops existing rules', () => {
    for (let i = 0; i < USER_RULES_CAP; i++) {
      const res = learnStore.upsertRule(
        { scope: 'app', matcher: `customapp${i}`, verdict: i % 2 === 0 ? 'on-goal' : 'drift' },
        10_000 + i
      );
      assert.equal(res.ok, true);
    }
    assert.equal(learnStore.getRulesState().rules.length, USER_RULES_CAP);

    // Updating existing rule still succeeds without consuming extra slot
    const replaceRes = learnStore.upsertRule({ scope: 'app', matcher: 'customapp5', verdict: 'drift' }, 20_000);
    assert.equal(replaceRes.ok, true);
    assert.equal(replaceRes.replaced, true);
    assert.equal(learnStore.getRulesState().rules.length, USER_RULES_CAP);

    // Adding #301 fails with friendly refusal and retains all 300 rules
    const overflow = learnStore.upsertRule({ scope: 'app', matcher: 'overflow-app', verdict: 'on-goal' }, 20_001);
    assert.equal(overflow.ok, false);
    assert.ok(overflow.error && overflow.error.includes('300'));
    assert.equal(learnStore.getRulesState().rules.length, USER_RULES_CAP);
    assert.ok(learnStore.lookupRule('customapp0.exe', 'Window') !== null);
  });

  it('batches hit counters in memory (0 writes inside 30s) and flushes at >=30s and on quit', () => {
    const inserted = learnStore.upsertRule({ scope: 'app', matcher: 'obsidian', verdict: 'on-goal' }, 1_000);
    assert.ok(inserted.rule);
    const ruleId = inserted.rule.id;

    const db = getDb();
    const revAfterCreate = db.getRevision();

    // 50 lookups within 29 seconds -> zero SQLite writes
    for (let s = 0; s < 29; s++) {
      learnStore.recordRuleHit(ruleId, 10_000 + s * 1000);
      const flushed = learnStore.maybeFlushHits(10_000 + s * 1000);
      assert.equal(flushed, false);
    }
    assert.equal(db.getRevision(), revAfterCreate, 'No DB writes allowed inside 30s batch window');

    // Advance >= 30s -> single flush persists exact count
    const flushedAt30 = learnStore.maybeFlushHits(10_000 + 30_000);
    assert.equal(flushedAt30, true);
    assert.equal(db.getRevision(), revAfterCreate + 1);

    learnStore.resetInMemory();
    const reloaded = learnStore.getRulesState().rules.find((r) => r.id === ruleId);
    assert.equal(reloaded?.hits, 29);

    // Simulate buffered hits flushed synchronously on quit
    learnStore.recordRuleHit(ruleId, 50_000);
    learnStore.recordRuleHit(ruleId, 51_000);
    learnStore.flushHitsNow(52_000);

    learnStore.resetInMemory();
    const reloadedAfterQuit = learnStore.getRulesState().rules.find((r) => r.id === ruleId);
    assert.equal(reloadedAfterQuit?.hits, 31);
    assert.equal(reloadedAfterQuit?.lastHitAt, 51_000);
  });

  it('matches brute-force evaluator across 10,000 random rules and lookup cases', () => {
    const rng = createRng(424242);
    const scopes: UserRuleScope[] = ['app', 'domain', 'keyword'];
    const sampleApps = ['code', 'chrome', 'slack', 'winword', 'obsidian', 'discord', 'msedge', 'notion'];
    const sampleDomains = ['github.com', 'docs.rs', 'youtube.com', 'portal.acme.dev', 'reddit.com', 'arxiv.org'];
    const sampleKeywords = ['pull request', 'tutorial', 'deep work', 'shorts', 'sprint planning', 'music'];

    const rules: UserRule[] = [];
    for (let i = 0; i < 180; i++) {
      const scope = scopes[Math.floor(rng() * scopes.length)];
      const raw =
        scope === 'app'
          ? sampleApps[Math.floor(rng() * sampleApps.length)] + (rng() > 0.5 ? `${i % 9}` : '')
          : scope === 'domain'
            ? (rng() > 0.5 ? 'sub.' : '') + sampleDomains[Math.floor(rng() * sampleDomains.length)]
            : sampleKeywords[Math.floor(rng() * sampleKeywords.length)] + (rng() > 0.7 ? ` ${i % 5}` : '');
      const norm = normalizeMatcher(raw, scope);
      if (!norm) continue;
      rules.push({
        id: `r_${i}`,
        scope,
        matcher: norm,
        verdict: rng() > 0.5 ? 'on-goal' : 'drift',
        createdAt: 1000 + i,
        hits: 0,
        lastHitAt: null
      });
    }

    const index = new UserRuleIndex(rules);
    for (let iter = 0; iter < 10_000; iter++) {
      const app = `${sampleApps[Math.floor(rng() * sampleApps.length)]}${rng() > 0.6 ? Math.floor(rng() * 10) : ''}.exe`;
      const kw1 = sampleKeywords[Math.floor(rng() * sampleKeywords.length)];
      const dom1 = sampleDomains[Math.floor(rng() * sampleDomains.length)];
      const title = `${rng() > 0.5 ? kw1 : 'Daily Work'} - ${rng() > 0.5 ? `sub.${dom1}` : dom1} - Browser`;
      const url = rng() > 0.4 ? `https://www.${dom1}/path/${iter}` : undefined;

      const got = index.lookup(app, title, url);
      const expected = lookupUserRuleBruteForce(rules, app, title, url);
      assert.equal(
        got?.id ?? null,
        expected?.id ?? null,
        `Mismatch at iter=${iter} for app=${app}, title=${title}, url=${url}`
      );
    }
  });

  it('meets < 0.05 ms p95 lookup latency across 300 active rules', () => {
    const rules: UserRule[] = [];
    for (let i = 0; i < 100; i++) {
      rules.push({
        id: `app_${i}`,
        scope: 'app',
        matcher: `benchapp${i}`,
        verdict: 'on-goal',
        createdAt: i,
        hits: 0,
        lastHitAt: null
      });
      rules.push({
        id: `dom_${i}`,
        scope: 'domain',
        matcher: `service${i}.example.org`,
        verdict: 'drift',
        createdAt: 100 + i,
        hits: 0,
        lastHitAt: null
      });
      rules.push({
        id: `kw_${i}`,
        scope: 'keyword',
        matcher: `topic_${i}_marker`,
        verdict: 'on-goal',
        createdAt: 200 + i,
        hits: 0,
        lastHitAt: null
      });
    }
    const index = new UserRuleIndex(rules);

    const probes: Array<[string, string, string | undefined]> = [
      ['benchapp42.exe', 'Editing topic_9_marker notes', 'https://service12.example.org/doc'],
      ['Code.exe', 'index.ts - no user rules matched', 'https://unlisted.site/page'],
      ['chrome.exe', 'Reading topic_77_marker guide', undefined],
      ['benchapp99.exe', 'Clean title', undefined]
    ];

    // Warm JIT
    for (let i = 0; i < 500; i++) {
      const [a, t, u] = probes[i % probes.length];
      index.lookup(a, t, u);
    }

    const timingsNs: number[] = [];
    const N = 3000;
    for (let i = 0; i < N; i++) {
      const [a, t, u] = probes[i % probes.length];
      const t0 = process.hrtime.bigint();
      index.lookup(a, t, u);
      const t1 = process.hrtime.bigint();
      timingsNs.push(Number(t1 - t0));
    }
    timingsNs.sort((a, b) => a - b);
    const p95Ms = timingsNs[Math.floor(timingsNs.length * 0.95)] / 1_000_000;
    assert.ok(p95Ms < 0.05, `Expected 300-rule p95 < 0.05 ms; got ${p95Ms.toFixed(5)} ms`);
  });
});
