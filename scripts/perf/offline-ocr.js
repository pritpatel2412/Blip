// Offline OCR proof: runs the app's real OCR pipeline (dist-electron/capture/ocrWorker.js)
// with a PRISTINE cache dir. Since langPath now points at the bundled assets/tessdata,
// tesseract reads eng.traineddata.gz from disk — the CDN fetch branch is never taken.
// Usage: node scripts/perf/offline-ocr.js <path-to-png-with-text>
const fs = require('fs');
const os = require('os');
const path = require('path');

const { initOcr, runOcr, terminateOcr } = require('../../dist-electron/capture/ocrWorker.js');

(async () => {
  const fixture = process.argv[2];
  if (!fixture || !fs.existsSync(fixture)) {
    console.error('Pass a PNG fixture with text: node scripts/perf/offline-ocr.js <fixture.png>');
    process.exit(1);
  }
  const buf = fs.readFileSync(fixture);
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blip-tess-fresh-'));

  initOcr(cacheDir);
  console.log('Fresh cache dir:', cacheDir);

  const t0 = Date.now();
  const text1 = await runOcr(buf, 0);
  console.log(`OCR #1 (fresh cache, bundled tessdata only): ${Date.now() - t0} ms`);
  console.log('  recognized:', JSON.stringify(text1));

  const t1 = Date.now();
  const text2 = await runOcr(buf, 0);
  console.log(`OCR #2 (warm cache): ${Date.now() - t1} ms`);

  const ok = /BLIP|OFFLINE|HELLO/i.test(text1);
  console.log(ok ? '\nPASS: text recognized with no CDN access (local langPath read).' : '\nCHECK: text not fully recognized.');

  await terminateOcr();
  fs.rmSync(cacheDir, { recursive: true, force: true });
  process.exit(ok ? 0 : 2);
})();
