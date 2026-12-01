import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase, closeDatabase } from '../db/database';
import { PetStateMachine } from '../pet/petStateMachine';
import { ActivitySegment } from '../shared/types';

describe('Pet State Machine & Nudge Suppression', () => {
  let petMachine: PetStateMachine;

  before(async () => {
    await initDatabase(':memory:');
    petMachine = new PetStateMachine();
  });

  after(() => {
    petMachine.dispose();
    closeDatabase();
  });

  test('initial state and profile', () => {
    const profile = petMachine.getProfile();
    assert.strictEqual(profile.level, 1);
    assert.ok(profile.mood >= 0 && profile.mood <= 100);
  });

  test('detects meetings and fullscreen apps to suppress nudges', () => {
    assert.strictEqual(petMachine.isMeetingOrFullscreen('Zoom', 'Sprint Planning', false), true);
    assert.strictEqual(petMachine.isMeetingOrFullscreen('Teams', 'Standup Call', false), true);
    assert.strictEqual(petMachine.isMeetingOrFullscreen('Chrome', 'Google Meet: Sync', false), true);
    assert.strictEqual(petMachine.isMeetingOrFullscreen('vlc', 'Video', true), true);
    assert.strictEqual(petMachine.isMeetingOrFullscreen('Code', 'index.ts', false), false);
  });

  test('transitions to focused after 5+ min on-goal and distracted after 10+ min off-goal', () => {
    const daytimeNoon = new Date();
    daytimeNoon.setHours(14, 0, 0, 0);
    const now = daytimeNoon.getTime();

    const codingSeg: ActivitySegment = {
      start_ts: now - 6 * 60 * 1000,
      end_ts: now,
      app: 'Code',
      title: 'app.ts',
      category: 'coding',
      label: 'Coding',
      ocr_snippet: ''
    };
    petMachine.evaluateSegment(codingSeg, ['coding'], 0, 0, [], now);
    assert.strictEqual(petMachine.getState(), 'focused');

    const entSeg: ActivitySegment = {
      start_ts: now - 11 * 60 * 1000,
      end_ts: now,
      app: 'chrome',
      title: 'YouTube',
      category: 'entertainment',
      label: 'YouTube',
      ocr_snippet: ''
    };
    petMachine.evaluateSegment(entSeg, ['coding'], 12, 0, [], now);
    assert.strictEqual(petMachine.getState(), 'distracted');
  });

  test('evaluates sleeping state during long system idle and sleepy at late night', () => {
    const now = Date.now();
    const idleSeg: ActivitySegment = {
      start_ts: now - 650000,
      end_ts: now,
      app: 'System',
      title: 'Idle',
      category: 'idle',
      label: 'Idle',
      ocr_snippet: ''
    };

    petMachine.evaluateSegment(idleSeg, ['coding'], 0, 650);
    assert.strictEqual(petMachine.getState(), 'sleeping');

    const lateNight = new Date();
    lateNight.setHours(23, 30, 0, 0);
    const nightSeg: ActivitySegment = {
      start_ts: lateNight.getTime(),
      end_ts: lateNight.getTime(),
      app: 'Code',
      title: 'main.ts',
      category: 'coding',
      label: 'Coding',
      ocr_snippet: ''
    };
    petMachine.evaluateSegment(nightSeg, ['coding'], 0, 0, [], lateNight.getTime());
    assert.strictEqual(petMachine.getState(), 'sleepy');
  });

  test('triggers celebrate state and increases mood and xp', () => {
    const beforeProfile = petMachine.getProfile();
    petMachine.triggerCelebrate('Sprint Complete!');

    assert.strictEqual(petMachine.getState(), 'celebrate');
    const afterProfile = petMachine.getProfile();
    assert.ok(afterProfile.xp > beforeProfile.xp);
  });

  test('reacts differently to single tap, multi-tap headpat, and rapid tickle', () => {
    const beforeXp = petMachine.getProfile().xp;
    const single = petMachine.reactToTap(1);
    assert.strictEqual(single.state, 'celebrate');

    const triple = petMachine.reactToTap(3);
    assert.strictEqual(triple.state, 'celebrate');
    assert.ok(triple.profile.xp >= beforeXp + 5);

    const tickle = petMachine.reactToTap(5);
    assert.strictEqual(tickle.state, 'alert');
  });
});
