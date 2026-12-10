import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();

function parseArgs(argv) {
  const out = {
    writeGolden: '',
    compareGolden: ''
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--write-golden' && argv[i + 1]) {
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
  const suiteOutput = await runAllBaselinePersonas();
  const serialized = JSON.stringify(suiteOutput, null, 2) + '\n';

  if (args.writeGolden) {
    fs.mkdirSync(path.dirname(args.writeGolden), { recursive: true });
    fs.writeFileSync(args.writeGolden, serialized, 'utf8');
    console.log(`[replay] Wrote golden file -> ${args.writeGolden}`);
  }

  if (args.compareGolden) {
    const expected = fs.readFileSync(args.compareGolden, 'utf8');
    if (expected !== serialized) {
      console.error(`[replay] BYTE MISMATCH vs golden ${args.compareGolden}`);
      process.exit(1);
    }
    console.log(`[replay] Byte-identical match verified against ${args.compareGolden}`);
  }

  for (const p of suiteOutput.personas) {
    console.log(
      `${p.personaId.padEnd(24)} | nudges=${p.nudgesFired} | detectDelaySec=${
        p.firstDriftDetectSec ?? '-'
      } | distractedTicks=${p.distractedTicks} | focusMin=${p.focusMinutes} | activeMin=${
        p.activeMinutes
      } | score=${p.focusScore}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
