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
      assert.strictEqual(actual, expected, 'Current baseline output drifted from Phase 0 golden snapshot');

      // Also verify master=true with all toggles OFF stays byte-identical to v1.0.6
      const togglesOff = await runAllBaselinePersonas('toggles-off');
      const normalizedOff = JSON.stringify({ ...togglesOff, engineMode: 'v1.0.6-baseline' }, null, 2) + '\n';
      assert.strictEqual(normalizedOff, expected, 'All toggles OFF must produce byte-identical v1.0.6 output');
    }
  });

  test('v1.0.7 learn mode reduces false nudges and speeds real-drift detection without hurting focus scores', async () => {
    const baseRun = await runAllBaselinePersonas('v1.0.6-baseline');
    const learnRun = await runAllBaselinePersonas('v1.0.7-learn');

    const baseById = new Map(baseRun.personas.map((p) => [p.personaId, p]));
    const learnById = new Map(learnRun.personas.map((p) => [p.personaId, p]));

    const coderBase = baseById.get('coder-loop')!;
    const coderLearn = learnById.get('coder-loop')!;
    const writerBase = baseById.get('writer-research')!;
    const writerLearn = learnById.get('writer-research')!;
    const awayBase = baseById.get('away-20-min')!;
    const awayLearn = learnById.get('away-20-min')!;
    const driftBase = baseById.get('real-drift-alt-tabber')!;
    const driftLearn = learnById.get('real-drift-alt-tabber')!;
    const lectureBase = baseById.get('student-lecture')!;
    const lectureLearn = learnById.get('student-lecture')!;

    assert.strictEqual(coderLearn.nudgesFired, 0, 'coder-loop should not false-nudge on RFC docs');
    assert.strictEqual(coderLearn.distractedTicks, 0, 'coder-loop should not flicker distracted on RFC docs');
    assert.ok(coderLearn.nudgesFired < coderBase.nudgesFired);
    assert.strictEqual(writerLearn.nudgesFired, 0, 'writer-research should not false-nudge on research tabs');
    assert.strictEqual(writerLearn.distractedTicks, 0, 'writer-research should not flicker distracted on 45s Reddit check');
    assert.ok(writerLearn.nudgesFired < writerBase.nudgesFired);
    assert.strictEqual(awayLearn.nudgesFired, 0, 'away-20-min should not false-nudge after 20m break');
    assert.ok(awayLearn.nudgesFired < awayBase.nudgesFired);
    assert.ok(lectureLearn.nudgesFired <= lectureBase.nudgesFired, 'student-lecture nudges must not exceed baseline');
    assert.ok(lectureLearn.distractedTicks < lectureBase.distractedTicks);

    assert.ok(driftLearn.nudgesFired >= 1, 'real-drift-alt-tabber must still trigger a drift nudge');
    assert.ok(
      driftLearn.firstDriftDetectSec !== null &&
        driftBase.firstDriftDetectSec !== null &&
        driftLearn.firstDriftDetectSec <= driftBase.firstDriftDetectSec + 120,
      'real-drift detection must not lag v1.0.6 by more than 120s'
    );

    // v1.0.6 parity: focus minutes, active minutes, and focus scores remain unchanged
    for (const id of ['coder-loop', 'student-lecture', 'writer-research', 'real-drift-alt-tabber', 'away-20-min']) {
      assert.strictEqual(learnById.get(id)!.focusMinutes, baseById.get(id)!.focusMinutes);
      assert.strictEqual(learnById.get(id)!.activeMinutes, baseById.get(id)!.activeMinutes);
      assert.strictEqual(learnById.get(id)!.focusScore, baseById.get(id)!.focusScore);
    }
  });
});
