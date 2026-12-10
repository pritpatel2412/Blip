import test, { describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { runAllBaselinePersonas } from './replay/replayRunner';
import { REPLAY_PERSONAS } from './replay/personas';

describe('Phase 0 Replay Harness — 5 Deterministic Personas', () => {
  test('produces deterministic baseline metrics across all 5 reference personas and matches golden snapshot when present', async () => {
    const run1 = await runAllBaselinePersonas();
    const run2 = await runAllBaselinePersonas();

    assert.strictEqual(run1.personas.length, REPLAY_PERSONAS.length);
    assert.strictEqual(JSON.stringify(run1), JSON.stringify(run2), 'Replay output must be strictly deterministic');

    const byId = new Map(run1.personas.map((p) => [p.personaId, p]));

    // Coder, lecture, writer, and away-20m personas document existing v1.0.6 baseline behavior
    const coder = byId.get('coder-loop')!;
    const lecture = byId.get('student-lecture')!;
    const realDrift = byId.get('real-drift-alt-tabber')!;
    const away = byId.get('away-20-min')!;

    assert.ok(coder.activeMinutes > 25, 'coder-loop should log active minutes');
    assert.ok(lecture.distractedTicks > 0, 'v1.0.6 flips lecture YouTube to distracted');
    assert.ok(realDrift.nudgesFired >= 1, 'real-drift-alt-tabber triggers drift nudge');
    assert.ok(away.nudgesFired >= 1, 'v1.0.6 triggers stale-timer nudge after 20m idle return');

    const goldenPath = path.resolve(process.cwd(), 'docs/build/logs/golden-v1.0.6/replay-golden.json');
    if (fs.existsSync(goldenPath)) {
      const expected = fs.readFileSync(goldenPath, 'utf8');
      const actual = JSON.stringify(run1, null, 2) + '\n';
      assert.strictEqual(actual, expected, 'Current output drifted from Phase 0 golden snapshot');
    }
  });
});
