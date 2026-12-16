import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { initDatabase, getDb, closeDatabase, resetAllInMemoryDbCaches } from '../db/database';
import { saveSettings } from '../db/settings';
import {
  ConsentStoreEntry,
  dateMsToFileTime,
  detectActiveCall,
  hasCallWindowHeuristic
} from '../capture/callAwareness';
import {
  computeSafeWindowCaptureRect,
  shouldSkipOcrForClassifiedWindow
} from '../capture/windowRect';
import {
  computeEffectiveCaptureIntervalMs,
  computeEffectiveOcrIntervalSec,
  runGuardedOcrCapture
} from '../capture/captureManager';
import { classifier, MAX_CLASSIFY_BATCH_SIZE } from '../classify/classifier';
import { goalManager } from '../goals/goalManager';
import { PetStateMachine, petStateMachine } from '../pet/petStateMachine';
import { correctionService, learnStore } from '../main/learn';
import { aggregateDaySegments } from '../summary/summaryAggregator';
import { buildDeterministicOpenUiRecap, buildOpenUiHostBindings, validateOpenUiProgram } from '../shared/openui';
import { llmManager } from '../main/llm';
import { getLocalDateString } from '../shared/date';

describe('Phase 5 upgrades: Call awareness, Day Replay corrections, Rect crop, Batching, OCR skip & Battery', () => {
  let tmpDir: string;
  let dbPath: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-phase5-test-'));
    dbPath = path.join(tmpDir, 'blip-phase5.db');
    await initDatabase(dbPath);
    classifier.initRules(tmpDir);
  });

  after(async () => {
    try {
      await getDb().flush();
    } catch {}
    closeDatabase();
    resetAllInMemoryDbCaches();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('5.1 Call awareness: ConsentStore mic/cam active, stale crash locks, registry failure fallback & toggle off', () => {
    const nowMs = Date.UTC(2026, 11, 15, 10, 0, 0);
    const activeStart = dateMsToFileTime(nowMs - 10 * 60_000);
    const stopped = dateMsToFileTime(nowMs - 5 * 60_000);
    const staleStart = dateMsToFileTime(nowMs - 24 * 3600_000);

    // 1. Active Zoom mic in NonPackaged ConsentStore (Stop == 0)
    const entriesActive: ConsentStoreEntry[] = [
      {
        capability: 'microphone',
        keyName: 'C:#Program Files#Zoom#bin#Zoom.exe',
        startFileTime: activeStart.toString(),
        stopFileTime: '0',
        isPackaged: false
      }
    ];
    const r1 = detectActiveCall({
      app: 'Code.exe',
      title: 'notes.md - VS Code',
      enabled: true,
      consentEntries: entriesActive,
      nowMs
    });
    assert.equal(r1.inCall, true);
    assert.equal(r1.source, 'consent-store');

    // 2. Stopped call (Stop > 0) -> NOT in call
    const rStopped = detectActiveCall({
      app: 'Code.exe',
      title: 'notes.md - VS Code',
      enabled: true,
      consentEntries: [{ ...entriesActive[0], stopFileTime: stopped.toString() }],
      nowMs
    });
    assert.equal(rStopped.inCall, false);

    // 3. Stale crash artifact (> 16h old Stop==0) + OS ScreenSketch noise ignored
    const rStaleAndNoise = detectActiveCall({
      app: 'Code.exe',
      title: 'main.ts - VS Code',
      enabled: true,
      consentEntries: [
        {
          capability: 'microphone',
          keyName: 'Microsoft.ScreenSketch_8wekyb3d8bbwe',
          startFileTime: activeStart.toString(),
          stopFileTime: '0',
          isPackaged: true
        },
        {
          capability: 'webcam',
          keyName: 'C:#Program Files#Google#Chrome#Application#chrome.exe',
          startFileTime: staleStart.toString(),
          stopFileTime: '0',
          isPackaged: false
        }
      ],
      nowMs
    });
    assert.equal(rStaleAndNoise.inCall, false);

    // 4. Registry failure falls back safely to window-title heuristic on Meet/Teams/Zoom and non-call passes
    assert.equal(hasCallWindowHeuristic('chrome.exe', 'Meet - abc-defg-hij - Google Chrome'), true);
    assert.equal(hasCallWindowHeuristic('ms-teams.exe', 'Standup | Microsoft Teams'), true);
    assert.equal(hasCallWindowHeuristic('Zoom.exe', 'Zoom Meeting'), true);
    const rFailedNonCall = detectActiveCall({
      app: 'Code.exe',
      title: 'index.ts - Blip',
      enabled: true,
      consentEntries: null,
      consentReadFailed: true,
      nowMs
    });
    assert.equal(rFailedNonCall.inCall, false);

    // 5. Off-switch restores exact v1.0.7 non-call detection
    const rOff = detectActiveCall({
      app: 'chrome.exe',
      title: 'Meet - abc-defg-hij',
      enabled: false,
      consentEntries: entriesActive,
      nowMs
    });
    assert.equal(rOff.inCall, false);
    assert.equal(rOff.source, 'disabled');
  });

  it('5.1 Meetings are neutral on Focus Score, suppress drift nudges, keep pet calm, and show in OpenUI recap', () => {
    const db = getDb();
    db.exec('DELETE FROM segments; DELETE FROM goals;');
    resetAllInMemoryDbCaches();

    const today = getLocalDateString();
    const base = new Date(`${today}T09:00:00`).getTime();
    const ins = db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    );
    // 60m coding + 40m meeting in two sessions
    ins.run(base, base + 60 * 60_000, 'Code.exe', 'feature.ts', 'coding', 'Coding', '');
    ins.run(base + 65 * 60_000, base + 90 * 60_000, 'chrome.exe', 'Meet - standup', 'meeting', 'Meeting: chrome', '');
    ins.run(base + 110 * 60_000, base + 125 * 60_000, 'ms-teams.exe', 'Sync | Microsoft Teams', 'meeting', 'Meeting: ms-teams', '');
    db.prepare('INSERT INTO goals (date, text, categories_json, apps_json, done) VALUES (?,?,?,?,?)').run(
      today,
      'Build v1.0.8 features',
      '["coding"]',
      '["code"]',
      0
    );

    const summary = classifier.computeTodaySummaryFromDb(today, ['coding'], ['code']);
    assert.equal(summary.focusScore, 100, 'Neutral meeting time must NOT reduce Focus Score');
    assert.equal(summary.activeMinutes, 100);

    // Drift nudge suppression during call
    const driftFired = goalManager.checkSegmentDrift(
      {
        start_ts: base,
        end_ts: base + 30 * 60_000,
        app: 'chrome.exe',
        title: 'Meet - standup',
        category: 'meeting',
        label: 'Meeting: chrome',
        ocr_snippet: ''
      },
      base + 30 * 60_000,
      { idleSeconds: 0, isFullscreen: false, inCall: true }
    );
    assert.equal(driftFired, false);

    petStateMachine.evaluateSegment(
      {
        start_ts: base,
        end_ts: base + 10 * 60_000,
        app: 'Zoom.exe',
        title: 'Zoom Meeting',
        category: 'meeting',
        label: 'Meeting',
        ocr_snippet: ''
      },
      ['coding'],
      20,
      0,
      []
    );
    assert.equal(petStateMachine.getState(), 'idle', 'Pet must stay calm idle during active calls');

    // Recap shows meeting count and minutes and passes strict OpenUI validator
    const aggr = aggregateDaySegments(today);
    assert.equal(aggr.meeting_count, 2);
    assert.equal(Math.round((aggr.category_times.meeting || 0) / 60000), 40);

    const bindings = buildOpenUiHostBindings({
      aggr,
      focusScore: summary.focusScore,
      goals: [{ text: 'Build v1.0.8 features', done: false }],
      petName: 'Mochi',
      petMoodLabel: 'Steady'
    });
    assert.equal(bindings.$meetingMinutes, 40);
    assert.equal(bindings.$meetingCount, 2);

    const openuiLang = buildDeterministicOpenUiRecap(bindings);
    assert.ok(openuiLang.includes('Meetings: 40 min (2 sessions)'));
    const validation = validateOpenUiProgram(openuiLang, bindings);
    assert.equal(validation.valid, true, validation.reason);
  });

  it('5.2 Day Replay one-click Meeting correction persists in My corrections and supports Undo', () => {
    const db = getDb();
    db.exec('DELETE FROM segments; DELETE FROM goals; DELETE FROM settings;');
    resetAllInMemoryDbCaches();

    const today = getLocalDateString();
    const base = new Date(`${today}T10:00:00`).getTime();
    db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    ).run(base, base + 25 * 60_000, 'gather.exe', 'Gather Lounge', 'browsing-unknown', 'Unknown', '');

    const res = correctionService.applyCorrection({
      scope: 'app',
      matcher: 'gather',
      verdict: 'meeting',
      alsoFixToday: true
    });
    assert.equal(res.ok, true);
    assert.ok(res.undoToken);
    assert.equal(res.updatedTodayCount, 1);

    // Appears in My corrections & classifies future segments immediately
    const rules = learnStore.getRulesState().rules;
    assert.ok(rules.some((r) => r.matcher === 'gather' && r.verdict === 'meeting'));
    const q = classifier.quickClassify('gather.exe', 'Gather Room');
    assert.equal(q.category, 'meeting');
    assert.equal(q.source, 'user-rule');

    // Undo cleanly reverts both rule and today segment
    const undoRes = correctionService.undoCorrection(res.undoToken!);
    assert.equal(undoRes.ok, true);
    assert.equal(learnStore.getRulesState().rules.some((r) => r.matcher === 'gather'), false);
    const rowAfterUndo = db.prepare<{ category: string }>('SELECT category FROM segments LIMIT 1').get();
    assert.equal(rowAfterUndo?.category, 'browsing-unknown');
  });

  it('5.3 #1 Window rect cropping across 100%/150%/200% DPI, dual monitors, maximized, minimized & error fallback', () => {
    // 100% single screen
    const r100 = computeSafeWindowCaptureRect(
      { left: 100, top: 80, right: 1100, bottom: 780 },
      { x: 0, y: 0, width: 1920, height: 1080 },
      false
    );
    assert.deepEqual(r100, { mode: 'window', x: 100, y: 80, w: 1000, h: 700, reason: 'clamped-window-rect' });

    // 150% DPI physical pixels + maximized invisible border (-12px)
    const r150Max = computeSafeWindowCaptureRect(
      { left: -12, top: -12, right: 2892, bottom: 1632 },
      { x: 0, y: 0, width: 2880, height: 1620 },
      false
    );
    assert.equal(r150Max.mode, 'window');
    assert.deepEqual({ x: r150Max.x, y: r150Max.y, w: r150Max.w, h: r150Max.h }, { x: 0, y: 0, w: 2880, h: 1620 });

    // 200% DPI dual monitor (negative left secondary monitor + partly off-screen window)
    const r200NegDual = computeSafeWindowCaptureRect(
      { left: -4200, top: -100, right: -2200, bottom: 1500 },
      { x: -3840, y: 0, width: 7680, height: 2160 },
      false
    );
    assert.equal(r200NegDual.mode, 'window');
    assert.deepEqual(
      { x: r200NegDual.x, y: r200NegDual.y, w: r200NegDual.w, h: r200NegDual.h },
      { x: -3840, y: 0, w: 1640, h: 1500 }
    );

    // Minimized window skipped cleanly (both flag and -32000 sentinel)
    assert.equal(computeSafeWindowCaptureRect({ left: 0, top: 0, right: 800, bottom: 600 }, { x: 0, y: 0, width: 1920, height: 1080 }, true).mode, 'skip-minimized');
    assert.equal(computeSafeWindowCaptureRect({ left: -32000, top: -32000, right: -31840, bottom: -31972 }, { x: 0, y: 0, width: 1920, height: 1080 }, false).mode, 'skip-minimized');

    // Missing/error rect -> fullscreen fallback
    const rErr = computeSafeWindowCaptureRect(null, { x: 0, y: 0, width: 1920, height: 1080 }, false);
    assert.equal(rErr.mode, 'fullscreen-fallback');
  });

  it('5.3 #2 Classifier LLM batch caps strictly at 30 items per call', async () => {
    const db = getDb();
    db.exec('DELETE FROM segments; DELETE FROM classification_cache;');
    resetAllInMemoryDbCaches();

    const now = Date.now();
    const ins = db.prepare(
      'INSERT INTO segments (start_ts, end_ts, app, title, category, label, ocr_snippet) VALUES (?,?,?,?,?,?,?)'
    );
    for (let i = 0; i < 65; i++) {
      ins.run(now - i * 1000, now - i * 1000 + 500, `App${i}.exe`, `Window ${i}`, 'browsing-unknown', 'Unknown', '');
    }

    const batchSizes: number[] = [];
    const origChatJson = llmManager.chatJSON.bind(llmManager);
    (llmManager as any).chatJSON = async (messages: Array<{ role: string; content: string }>) => {
      const userText = messages[1]?.content || '';
      const markerIdx = userText.indexOf('Items:\n');
      const items = JSON.parse(userText.slice(markerIdx + 'Items:\n'.length));
      batchSizes.push(items.length);
      return {
        items: items.map((it: { id: number }) => ({
          id: it.id,
          category: 'coding',
          activity_label: 'Coded test',
          confidence: 0.9
        }))
      };
    };

    try {
      assert.equal(MAX_CLASSIFY_BATCH_SIZE, 30);
      const updated = await classifier.processUnknownBatch();
      assert.equal(updated, 65);
      assert.deepEqual(batchSizes, [30, 30, 5]);
    } finally {
      (llmManager as any).chatJSON = origChatJson;
    }
  });

  it('5.3 #3 Nudges use local templates immediately with zero LLM delay', async () => {
    saveSettings({ maxNudgesPerDay: 20, nudgeMinIntervalMin: 5 });
    const machine = new PetStateMachine();
    let llmCalled = 0;
    const origChatJson = llmManager.chatJSON.bind(llmManager);
    (llmManager as any).chatJSON = async () => {
      llmCalled++;
      return { nudge: 'Should never be called' };
    };
    try {
      const t0 = performance.now();
      const fired = await machine.triggerNudge('reddit.exe', 'r/programming', 'drift', false);
      const elapsed = performance.now() - t0;
      assert.equal(fired, true);
      assert.equal(llmCalled, 0);
      assert.ok(elapsed < 50, `Expected instant nudge (<50ms), got ${elapsed.toFixed(1)}ms`);
    } finally {
      (llmManager as any).chatJSON = origChatJson;
      machine.dispose();
    }
  });

  it('5.3 #4 External font & CDN audit across renderer HTML, source & built dist bundles', () => {
    const htmlPath = path.resolve(__dirname, '../../src/renderer/index.html');
    const html = fs.readFileSync(htmlPath, 'utf-8');
    assert.equal(/fonts\.googleapis|fonts\.gstatic|unpkg|jsdelivr|cdnjs/i.test(html), false);

    const distAssetsDir = path.resolve(__dirname, '../../dist/assets');
    if (fs.existsSync(distAssetsDir)) {
      const files = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js') || f.endsWith('.css'));
      for (const file of files) {
        const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf-8');
        for (const banned of [
          'fonts.googleapis.com',
          'fonts.gstatic.com',
          'dgoeivjus9jfp.cloudfront.net',
          'phc_3OLW53x09ZTVZSV6BEpj5uycj3ooqR6KOemOjx04e3D',
          'unpkg.com',
          'cdn.jsdelivr.net',
          'cdnjs.cloudflare.com'
        ]) {
          assert.equal(content.includes(banned), false, `Bundle ${file} contains banned host/key: ${banned}`);
        }
      }
    }
  });

  it('5.3 #5 Narrow OCR skip applies only to non-browser confident rules and preserves browser post-OCR scrub', async () => {
    assert.equal(shouldSkipOcrForClassifiedWindow('Code.exe', 'rule'), true);
    assert.equal(shouldSkipOcrForClassifiedWindow('obsidian.exe', 'user-rule'), true);
    assert.equal(shouldSkipOcrForClassifiedWindow('UnknownApp.exe', 'fallback'), false);

    // Browsers NEVER skip OCR so post-OCR privacy/incognito scrub works!
    for (const browser of ['chrome.exe', 'msedge.exe', 'brave.exe', 'firefox.exe', 'arc.exe']) {
      assert.equal(shouldSkipOcrForClassifiedWindow(browser, 'rule'), false, `${browser} must never skip OCR`);
      assert.equal(shouldSkipOcrForClassifiedWindow(browser, 'user-rule'), false, `${browser} must never skip user-rule OCR`);
    }

    // Prove browser post-OCR capture still catches a blocklisted word inside OCR text
    let captureInvoked = 0;
    const text = await runGuardedOcrCapture(
      {
        appName: 'chrome.exe',
        windowTitle: 'Dashboard - Google Chrome',
        titlesOnlyMode: false,
        blocklist: ['bank', 'incognito'],
        ocrMinSec: 30,
        platform: 'win32'
      },
      {
        captureWinFn: async () => {
          captureInvoked++;
          return { app: 'chrome.exe', title: 'Dashboard - Google Chrome', text: 'Chase Bank checking account' };
        },
        captureThumbnailFn: async () => null,
        runOcrFn: async () => null,
        markOcrRunFn: () => {}
      }
    );
    assert.equal(captureInvoked, 1);
    assert.ok(text && text.toLowerCase().includes('bank'));
  });

  it('5.3 #6 Battery-aware pacing slows capture (1.5x) and OCR (2x) on battery', () => {
    assert.equal(computeEffectiveCaptureIntervalMs(5, true, false), 5000);
    assert.equal(computeEffectiveCaptureIntervalMs(5, true, true), 7500);
    assert.equal(computeEffectiveCaptureIntervalMs(5, false, true), 5000);

    assert.equal(computeEffectiveOcrIntervalSec(30, true, false), 30);
    assert.equal(computeEffectiveOcrIntervalSec(30, true, true), 60);
    assert.equal(computeEffectiveOcrIntervalSec(30, false, true), 30);
  });
});
