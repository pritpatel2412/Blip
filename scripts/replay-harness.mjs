import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();

function parseArgs(argv) {
  const out = {
    mode: 'baseline',
    writeGolden: '',
    compareGolden: ''
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--mode' && argv[i + 1]) {
      out.mode = argv[++i];
    } else if (argv[i] === '--write-golden' && argv[i + 1]) {
      out.writeGolden = path.resolve(rootDir, argv[++i]);
    } else if (argv[i] === '--compare-golden' && argv[i + 1]) {
      out.compareGolden = path.resolve(rootDir, argv[++i]);
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const runnerPath = path.join(rootDir, 'dist-electron', 'tests', 'replay', 'replayRunner.js');
  if (!fs.existsSync(runnerPath)) {
    throw new Error(`Missing compiled replay runner at ${runnerPath}. Run "npm run build:electron" first.`);
  }
  const { runAllBaselinePersonas } = require(runnerPath);
  const engineMode =
    args.mode === 'learn'
      ? 'v1.0.7-learn'
      : args.mode === 'toggles-off'
        ? 'toggles-off'
        : 'v1.0.6-baseline';
  const suiteOutput = await runAllBaselinePersonas(engineMode);
  const serialized = JSON.stringify(suiteOutput, null, 2) + '\n';

  if (args.writeGolden) {
    fs.mkdirSync(path.dirname(args.writeGolden), { recursive: true });
    fs.writeFileSync(args.writeGolden, serialized, 'utf8');
    console.log(`[replay] Wrote golden file -> ${args.writeGolden}`);
  }

  if (args.compareGolden) {
    const expected = fs.readFileSync(args.compareGolden, 'utf8');
    const normalizedActual = JSON.stringify({ ...suiteOutput, engineMode: 'v1.0.6-baseline' }, null, 2) + '\n';
    if (expected !== normalizedActual) {
      console.error(`[replay] BYTE MISMATCH vs golden ${args.compareGolden}`);
      process.exit(1);
    }
    console.log(`[replay] Byte-identical match verified against ${args.compareGolden}`);
  }

  const goldenPath = path.join(rootDir, 'docs', 'build', 'logs', 'golden-v1.0.6', 'replay-golden.json');
  const goldenById = fs.existsSync(goldenPath)
    ? new Map(JSON.parse(fs.readFileSync(goldenPath, 'utf8')).personas.map((p) => [p.personaId, p]))
    : null;

  console.log(`[replay] Mode: ${suiteOutput.engineMode}`);
  for (const p of suiteOutput.personas) {
    const g = goldenById?.get(p.personaId);
    const cmp =
      args.mode === 'learn' && g
        ? ` | baselineNudges=${g.nudgesFired} | baselineDelay=${g.firstDriftDetectSec ?? '-'}`
        : '';
    console.log(
      `${p.personaId.padEnd(24)} | nudges=${p.nudgesFired} | detectDelaySec=${
        p.firstDriftDetectSec ?? '-'
      } | distractedTicks=${p.distractedTicks} | focusMin=${p.focusMinutes} | activeMin=${
        p.activeMinutes
      } | score=${p.focusScore}${cmp}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
