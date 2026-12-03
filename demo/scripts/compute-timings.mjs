#!/usr/bin/env node
// Computes per-line voiceover timings for the Blip launch video.
//
// If demo/audio/voiceover.wav exists (your own recording, 9 lines with audible
// pauses between them), it segments the file by silence and matches segments
// to the 9 script lines in order. Otherwise it falls back to the guide TTS
// line files in brag-output/vo/.
//
// Writes timings.json: { voDur1..voDur9, voStart9, total, source }
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const VO_WAV = join(ROOT, 'demo', 'audio', 'voiceover.wav');
const GUIDE_DIR = join(ROOT, 'brag-output', 'vo');
const OUT = join(ROOT, 'brag-output', 'timings.json');

const SCENE_STARTS = [0.5, 6.5, 14.4, 22.4, 32.5, 42.4, 52.4, 64.4, 77.8];
const SLOTS = [6, 8, 8, 10, 10, 10, 12, 9, 11];

function ffprobe(path) {
  return parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], { encoding: 'utf-8' }).trim());
}

function segmentBySilence(wav) {
  // ffmpeg silencedetect: find pauses of >= 0.35s below -38dB
  const out = execFileSync('ffmpeg', [
    '-i', wav, '-af', 'silencedetect=noise=-38dB:d=0.35', '-f', 'null', '-'
  ], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
  const starts = [];
  const ends = [];
  for (const line of out.split('\n')) {
    const sm = line.match(/silence_start:\s*([\d.]+)/);
    if (sm) starts.push(parseFloat(sm[1]));
    const em = line.match(/silence_end:\s*([\d.]+)/);
    if (em) ends.push(parseFloat(em[1]));
  }
  const total = ffprobe(wav);
  const segments = [];
  let cursor = 0;
  for (let i = 0; i < starts.length; i++) {
    segments.push([cursor, starts[i]]);
    cursor = ends[i];
  }
  segments.push([cursor, total]);
  return segments.filter(([a, b]) => b - a > 0.3);
}

function main() {
  let timings = { source: 'guide', voStart9: 4.8 };
  if (existsSync(VO_WAV)) {
    const segs = segmentBySilence(VO_WAV);
    if (segs.length === 9) {
      for (let i = 0; i < 9; i++) {
        timings['voDur' + (i + 1)] = +(segs[i][1] - segs[i][0]).toFixed(2);
      }
      timings.source = 'demo/audio/voiceover.wav (silence-segmented)';
      console.log('[timings] segmented 9 lines from demo/audio/voiceover.wav');
    } else {
      console.warn(`[timings] voiceover.wav yielded ${segs.length} segments (expected 9); falling back to guide timings.`);
      timings.source = 'guide (voiceover.wav segmentation failed)';
    }
  }
  if (!timings.voDur1) {
    for (let i = 0; i < 9; i++) {
      const wav = join(GUIDE_DIR, `line${String(i + 1).padStart(2, '0')}.wav`);
      timings['voDur' + (i + 1)] = +ffprobe(wav).toFixed(2);
    }
    console.log('[timings] using guide TTS line durations');
  }
  // sanity: each line must fit its scene slot
  for (let i = 0; i < 9; i++) {
    const d = timings['voDur' + (i + 1)];
    const slotStart = i === 0 ? 0 : [0, 6, 14, 22, 32, 42, 52, 64][i];
    const free = SLOTS[i] - (SCENE_STARTS[i] - slotStart) - 0.3;
    if (d > free) {
      console.warn(`[timings] WARNING: line ${i + 1} is ${d}s but the scene has ~${free.toFixed(1)}s of room.`);
    }
  }
  timings.total = 84;
  writeFileSync(OUT, JSON.stringify(timings, null, 2));
  console.log('[timings] wrote', OUT);
}

main();
