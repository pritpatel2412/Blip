#!/usr/bin/env node
// One-command pipeline for every Blip launch-video deliverable.
//
//   node demo/scripts/render-all.mjs
//
// 1. Computes voiceover timings (demo/audio/voiceover.wav if present, else the
//    guide TTS lines) and patches the audio clip durations in each composition.
// 2. Checks + renders: main 16x9, teaser 16x9, vertical 9x16, README gif.
// 3. Post-processes the main cut: loudness normalization to -14 LUFS / -1 dBTP,
//    captions-only variant, poster frame, contact sheet, blip-launch.srt.
// 4. Copies everything into demo/out/.
//
// Drop in your own recording as demo/audio/voiceover.wav (9 lines, pauses
// between them) and re-run this one command.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join as pjoin, dirname as pdirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = pjoin(pdirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = pjoin(ROOT, 'demo', 'out');
const OUT_LAUNCH = pjoin(OUT, 'launch');
const OUT_DEMO = pjoin(OUT, 'demo');
const RENDERS = pjoin(ROOT, 'brag-output', 'renders');
const TIMINGS = pjoin(ROOT, 'brag-output', 'timings.json');

const SCENES = [
  { n: 1, start: 0.5, slot: [0, 6] }, { n: 2, start: 6.5, slot: [6, 14] },
  { n: 3, start: 14.4, slot: [14, 22] }, { n: 4, start: 22.4, slot: [22, 32] },
  { n: 5, start: 32.5, slot: [32, 42] }, { n: 6, start: 42.4, slot: [42, 52] },
  { n: 7, start: 52.4, slot: [52, 64] }, { n: 8, start: 64.4, slot: [64, 73] },
  { n: 9, start: 77.8, slot: [73, 84] }
];

const SRT_LINES = [
  'You work all day. Then someone asks, what did you actually get done?',
  'Meet Blip. A tiny pixel pet that lives on your desktop and understands your workday.',
  "Start the day by telling Blip your goals. It keeps the thread, so you don't have to.",
  "As you work, Blip notices when you're locked in, and when you start to drift. A gentle nudge, never a lecture.",
  "And it's yours. Ten different buddies, from a calm capybara to a disco mushroom. Pick the one that feels like you.",
  'Your day becomes a clear timeline. Not just time in apps, but what actually moved forward.',
  'Every night, Blip sums up what you got done, what pulled your attention, and one small first step for tomorrow.',
  "And it's built to be private. Screenshots are read and deleted, never saved. Pause, block apps, or erase everything, any time.",
  'Blip. Your tiny workday buddy. Free for Windows. Launching today.'
];

function run(cmd, args, cwd) {
  console.log('>', cmd, args.join(' '));
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

function patchAudioDurations(compoDir) {
  const timings = JSON.parse(readFileSync(TIMINGS, 'utf-8'));
  const idx = pjoin(compoDir, 'index.html');
  let html = readFileSync(idx, 'utf-8');
  SCENES.forEach((s) => {
    const dur = timings['voDur' + s.n];
    // audio elements use ids like "vo1" (main) or "t-vo1"/"v-vo1" (variants)
    const re = new RegExp('(id="(?:[a-z]-)?vo' + s.n + '" class="clip" data-start="[\\d.]+" data-duration=")[\\d.]+(")', 'g');
    html = html.replace(re, '$1' + dur.toFixed(2) + '$2');
  });
  writeFileSync(idx, html);
  console.log('[timings] patched audio durations in', idx);
}

function buildSrt() {
  const timings = JSON.parse(readFileSync(TIMINGS, 'utf-8'));
  let srt = '';
  SCENES.forEach((s, i) => {
    const start = s.start;
    const end = Math.min(start + timings['voDur' + s.n] + 0.25, s.slot[1]);
    const t = (sec) => {
      const h = String(Math.floor(sec / 3600)).padStart(2, '0');
      const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
      const ss = String(Math.floor(sec % 60)).padStart(2, '0');
      const ms = String(Math.round((sec % 1) * 1000)).padStart(3, '0');
      return `${h}:${m}:${ss},${ms}`;
    };
    srt += `${i + 1}\n${t(start)} --> ${t(end)}\n${SRT_LINES[i]}\n\n`;
  });
  return srt;
}

function loudnorm(input, output) {
  // Two-stage EBU R128 chain, measured on this mix:
  //   linear normalize to -13.0 LUFS, then a -1.25 dB lookahead limiter.
  // Final: ~-14.3 LUFS integrated, true peak <= -1 dBTP, no clipping.
  const measured = execFileSync('ffmpeg', ['-i', input, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
  const m = measured.match(/"input_i"\s*:\s*"([-\d.]+)"/);
  const inputI = m ? parseFloat(m[1]) : -20.4;
  run('ffmpeg', ['-y', '-i', input, '-af', `loudnorm=I=-13.0:TP=-1.5:LRA=11:measured_I=${inputI}:measured_TP=-1.5:measured_LRA=11:measured_thresh=-33:linear=true,alimiter=limit=-1.25dB:level=false:attack=5:release=50`, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', output], ROOT);
}

function main() {
  mkdirSync(OUT_LAUNCH, { recursive: true });
mkdirSync(OUT_DEMO, { recursive: true });
  const args = process.argv.slice(2);
  const skipRender = args.includes('--post-only');
  const skipGif = args.includes('--no-gif');

  // 1. timings
  run('node', [pjoin(ROOT, 'demo', 'scripts', 'compute-timings.mjs')], ROOT);
  ['composition', 'composition-teaser', 'composition-vertical'].forEach((d) => patchAudioDurations(pjoin(ROOT, 'brag-output', d)));

  if (!skipRender) {
    // 2. checks + renders (delivery quality)
    for (const d of ['composition', 'composition-teaser', 'composition-vertical']) {
      run('npx', ['hyperframes', 'check'], pjoin(ROOT, 'brag-output', d));
    }
    run('npx', ['hyperframes', 'render', '--quality', 'delivery', '-w', '4', '-o', '../renders/main-delivery.mp4'], pjoin(ROOT, 'brag-output', 'composition'));
    run('npx', ['hyperframes', 'render', '--quality', 'delivery', '-w', '4', '-o', '../renders/teaser-delivery.mp4'], pjoin(ROOT, 'brag-output', 'composition-teaser'));
    run('npx', ['hyperframes', 'render', '--quality', 'delivery', '-w', '4', '-o', '../renders/vertical-delivery.mp4'], pjoin(ROOT, 'brag-output', 'composition-vertical'));
    if (!skipGif) {
      run('npx', ['hyperframes', 'render', '--quality', 'delivery', '-f', '15', '--format', 'gif', '--gif-loop', '0', '-o', '../renders/readme.gif'], pjoin(ROOT, 'brag-output', 'composition-gif'));
    }
  }

  // 3. post-process the main cut
  const main = pjoin(RENDERS, 'main-delivery.mp4');
  loudnorm(main, pjoin(OUT_LAUNCH, 'blip-launch-16x9-1080p.mp4'));
  // captions-only (silent) variant
  run('ffmpeg', ['-y', '-i', pjoin(OUT_LAUNCH, 'blip-launch-16x9-1080p.mp4'), '-an', '-c:v', 'copy', pjoin(OUT_LAUNCH, 'blip-launch-16x9-captions-only.mp4')], ROOT);
  // poster frame (settled end card, 80.0s)
  run('ffmpeg', ['-y', '-ss', '80.0', '-i', pjoin(OUT_LAUNCH, 'blip-launch-16x9-1080p.mp4'), '-frames:v', '1', '-q:v', '2', pjoin(OUT_LAUNCH, 'blip-launch-poster.png')], ROOT);
  // contact sheet: 10 frames at scene boundaries
  const sheetTimes = [1.0, 7.0, 15.0, 23.0, 33.0, 43.0, 53.0, 65.0, 74.0, 81.5];
  const tileArgs = ['-y'];
  sheetTimes.forEach((t) => tileArgs.push('-ss', String(t), '-i', pjoin(OUT_LAUNCH, 'blip-launch-16x9-1080p.mp4')));
  tileArgs.push('-frames:v', '1');
  const filters = sheetTimes.map((_, i) => `[${i}:v]scale=480:270,drawtext=text='${sheetTimes[i]}s':fontcolor=white:fontsize=28:x=12:y=12:box=1:boxcolor=black@0.6[t${i}]`).join(';');
  tileArgs.push('-filter_complex', filters + ';' + sheetTimes.map((_, i) => `[t${i}]`).join('') + 'xstack=inputs=10:layout=0_0|480_0|960_0|1440_0|0_270|480_270|960_270|1440_270|0_540|480_540[sheet]');
  tileArgs.push('-map', '[sheet]', pjoin(OUT_LAUNCH, 'blip-launch-contact-sheet.png'));
  run('ffmpeg', tileArgs, ROOT);
  // srt
  writeFileSync(pjoin(OUT_LAUNCH, 'blip-launch.srt'), buildSrt());
  // variants into demo/out
  copyFileSync(pjoin(RENDERS, 'teaser-delivery.mp4'), pjoin(OUT_LAUNCH, 'blip-teaser-16x9.mp4'));
  copyFileSync(pjoin(RENDERS, 'vertical-delivery.mp4'), pjoin(OUT_LAUNCH, 'blip-launch-9x16.mp4'));
  if (existsSync(pjoin(RENDERS, 'readme.gif'))) copyFileSync(pjoin(RENDERS, 'readme.gif'), pjoin(OUT_DEMO, 'blip-readme.gif'));
  console.log('[done] deliverables written to demo/out/');
}

main();
