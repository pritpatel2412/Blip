import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase, closeDatabase } from '../db/database';
import { GoalManager } from '../goals/goalManager';
import { ActivitySegment } from '../shared/types';

describe('Goals & Drift Detection', () => {
  let goalManager: GoalManager;

  before(async () => {
    await initDatabase(':memory:');
    goalManager = new GoalManager();
  });

  after(() => {
    closeDatabase();
  });

  test('adds and retrieves today goals with categories and apps', () => {
    const goal = goalManager.addGoal('Build Blip app', ['coding', 'writing'], ['code']);
    assert.strictEqual(goal.text, 'Build Blip app');
    assert.deepStrictEqual(goal.categories, ['coding', 'writing']);
    assert.deepStrictEqual(goal.apps, ['code']);

    const todayGoals = goalManager.getTodayGoals();
    assert.ok(todayGoals.length >= 1);
    assert.strictEqual(todayGoals[todayGoals.length - 1].text, 'Build Blip app');

    assert.throws(() => goalManager.addGoal('   ', ['coding']), /cannot be empty/i);
  });

  test('toggles goal completion', () => {
    const goals = goalManager.getTodayGoals();
    const g = goals[0];
    assert.strictEqual(g.done, false);

    const doneState = goalManager.toggleGoalDone(g.id!);
    assert.strictEqual(doneState, true);

    const recheck = goalManager.getTodayGoals();
    assert.strictEqual(recheck[0].done, true);
  });

  test('starts and tracks focus sprints', () => {
    const session = goalManager.startFocusSession(25, 'Test Sprint');
    assert.strictEqual(session.isActive, true);
    assert.strictEqual(session.durationMinutes, 25);

    const active = goalManager.getActiveSession();
    assert.ok(active);
    assert.strictEqual(active.isActive, true);

    goalManager.stopFocusSession();
    assert.strictEqual(goalManager.getActiveSession(), null);
  });

  test('detects drift when off-goal exceeds threshold while a goal is active', () => {
    goalManager.addGoal('Stay focused on coding', ['coding']);

    let driftNotified = false;
    goalManager.onDrift(() => {
      driftNotified = true;
    });

    const now = Date.now();
    const driftSegment: ActivitySegment = {
      start_ts: now - 12 * 60 * 1000,
      end_ts: now,
      app: 'netflix',
      title: 'Movie',
      category: 'entertainment',
      label: 'Watching movie',
      ocr_snippet: ''
    };

    const isDrift = goalManager.checkSegmentDrift(driftSegment, now);
    assert.strictEqual(isDrift, true);
    assert.strictEqual(driftNotified, true);
  });
});
