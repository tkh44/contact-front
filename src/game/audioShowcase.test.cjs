'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');

const ROOT = path.resolve(__dirname, '../..');
const AUDIO_DIR = path.join(ROOT, 'assets', 'audio', 'radio');
const MANIFEST_PATH = path.join(AUDIO_DIR, 'manifest.json');

test('assets/audio/radio/manifest.json integrity and Opus asset bounds', () => {
  assert.ok(fs.existsSync(MANIFEST_PATH), 'manifest.json must exist');
  const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
  assert.ok(!raw.includes('/tmp/'), 'manifest.json must not contain /tmp/ paths');
  assert.ok(!raw.includes('.wav'), 'manifest.json must not reference bulky .wav files');

  const manifest = JSON.parse(raw);
  assert.equal(manifest.model, 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign');
  assert.ok(typeof manifest.dsp === 'string' && manifest.dsp.includes('280'), 'DSP chain documented');
  assert.ok(Array.isArray(manifest.samples) && manifest.samples.length === 10, 'Expected 10 audio clips');

  const ids = new Set();
  let totalBytes = 0;
  let radioBytes = 0;

  for (const sample of manifest.samples) {
    assert.ok(sample.id && !ids.has(sample.id), `Unique clip id required: ${sample.id}`);
    ids.add(sample.id);
    assert.ok(['Orelia', 'Severia', 'Trailer'].includes(sample.faction), `Valid faction for ${sample.id}`);
    assert.ok(sample.callsign && sample.category && sample.text && sample.instruct, `Metadata required for ${sample.id}`);
    assert.equal(sample.url, `assets/audio/radio/${sample.id}.ogg`, `Relative .ogg URL for ${sample.id}`);

    const filePath = path.join(ROOT, sample.url);
    assert.ok(fs.existsSync(filePath), `Audio file must exist: ${sample.url}`);
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'OggS', `${sample.url} must be valid Ogg container`);
    assert.ok(buf.length > 500, `${sample.url} must be non-trivial`);
    assert.ok(buf.length < 200 * 1024, `${sample.url} must be < 200 KB (got ${buf.length} bytes)`);

    totalBytes += buf.length;
    if (sample.is_radio) radioBytes += buf.length;
  }

  // Ensure no stray .wav files are tracked under assets/audio/
  const walk = (dir, out = []) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, out);
      else out.push(full);
    }
    return out;
  };
  const allAudioFiles = walk(path.join(ROOT, 'assets', 'audio'));
  assert.equal(
    allAudioFiles.filter((f) => f.toLowerCase().endsWith('.wav')).length,
    0,
    'Repo must not ship .wav files in assets/audio/'
  );
  assert.ok(radioBytes < 70 * 1024, `9 radio clips should stay under 70 KB (got ${radioBytes} bytes)`);
  assert.ok(totalBytes < 250 * 1024, `All 10 clips combined should stay lean (got ${totalBytes} bytes)`);
});

test('radio clip categories match radioChatter.js', () => {
  const { RADIO_CATEGORIES } = require('./radioChatter.js');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  for (const sample of manifest.samples) {
    if (sample.is_radio) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(RADIO_CATEGORIES, sample.category),
        `Unknown radioChatter.js category ${sample.category} on ${sample.id}`
      );
    }
  }
});

test('#audio tab, lazy app wiring, audioShowcase.js, server MIME, and build scripts', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const engineTabIdx = html.indexOf('id="tab-engine"');
  const audioTabIdx = html.indexOf('id="tab-audio"');
  assert.ok(engineTabIdx > 0 && audioTabIdx > engineTabIdx, '#tab-audio must appear after #tab-engine');
  assert.match(html, /id="tab-audio"[^>]*data-tab="audio"[^>]*aria-controls="panel-audio"/s);
  assert.match(html, /id="panel-audio"[^>]*data-panel="audio"[^>]*hidden/s);

  const appJs = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appJs, /import\s*\{\s*initAudioShowcase\s*\}\s*from\s*'\.\/audioShowcase\.js'/);
  assert.match(appJs, /\['audio',\s*initAudioTab\]/);

  const showcaseSrc = fs.readFileSync(path.join(ROOT, 'src', 'audioShowcase.js'), 'utf8');
  assert.ok(showcaseSrc.includes('preload="none"'), 'audioShowcase.js must use preload="none" for lazy loading');

  const serverJs = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(serverJs, /'\.ogg'\s*:\s*'audio\/ogg'/);

  const buildDist = fs.readFileSync(path.join(ROOT, 'scripts', 'build_dist.mjs'), 'utf8');
  assert.ok(buildDist.includes("'assets', 'audio'"), 'build_dist.mjs must copy assets/audio');
  assert.ok(buildDist.includes('audio/ogg'), 'build_dist.mjs _headers must set audio/ogg');

  const buildOffline = fs.readFileSync(path.join(ROOT, 'scripts', 'build_offline.mjs'), 'utf8');
  assert.ok(buildOffline.includes("'assets/audio'"), 'build_offline.mjs must copy assets/audio');

  const { filterAudioSamples, computeAudioSummary } = require('../audioShowcase.js');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const summary = computeAudioSummary(manifest);
  assert.equal(summary.totalClips, 10);
  assert.equal(summary.radioClips, 9);
  assert.equal(summary.counts.Orelia, 6);
  assert.equal(summary.counts.Severia, 3);
  assert.equal(summary.counts.Trailer, 1);
  assert.equal(filterAudioSamples(manifest.samples, 'all').length, 10);
  assert.equal(filterAudioSamples(manifest.samples, 'Orelia').length, 6);
  assert.equal(filterAudioSamples(manifest.samples, 'Severia').length, 3);
  assert.equal(filterAudioSamples(manifest.samples, 'Trailer').length, 1);
});
