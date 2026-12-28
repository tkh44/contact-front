#!/usr/bin/env node
// node scripts/trailer/make_contact_sheet.mjs [--clipsDir=...] [--out=...png]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ffmpeg = '/usr/bin/ffmpeg';
const names = [
  ['01_map_siversk_flyover', '01 Siversk Flyover'],
  ['02_cc_deploy_los', '02 Tactical Deployment'],
  ['03_boarding_mechanized', '03 Mechanized Advance'],
  ['04_sculpted_squad_cover', '04 Fire & Maneuver'],
  ['05_living_battle_combat', '05 Wide-Scale Battle'],
  ['06_studio_showcase', '06 Multi-Theater & Heroes'],
];
// Sample the live UI, impacts and cuts by frame. Uniform intervals skip the
// loaded-seat display and would give Broken Axle two of the four hero tiles.
const samples = [
  [29, 91, 154, 211],
  [25, 126, 192, 255],
  [58, 108, 132, 296],
  [26, 101, 206, 276],
  [48, 225, 276, 501],
  [32, 70, 127, 169],
];

function run(binary, args) {
  const result = spawnSync(binary, args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(binary + ' failed: ' + (result.stderr.trim() || result.signal));
  return result.stdout;
}

function probe(file) {
  const { streams: [v], format } = JSON.parse(run('/usr/bin/ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,avg_frame_rate,duration,nb_frames,bit_rate:format=duration,bit_rate,size',
    '-of', 'json', file,
  ]));
  if (!v) throw new Error('No video stream in ' + file);
  const [n, d] = v.avg_frame_rate.split('/').map(Number);
  const duration = Number(v.duration ?? format.duration);
  if (!(duration > 0 && Number.isFinite(duration))) throw new Error('Invalid duration in ' + file);
  return {
    width: v.width, height: v.height, fps: d ? +(n / d).toFixed(3) : null,
    duration, bitrate: Number(v.bit_rate ?? format.bit_rate) || null,
    nb_frames: Number(v.nb_frames) || null, size_mb: +(Number(format.size) / 1e6).toFixed(2),
  };
}

// Decode each clip once. Trim before scaling and reset every selected frame
// to PTS zero so framesync sees exactly one simultaneous 4-by-6 image.
function filterGraph(rows, labels) {
  const filters = [], tiles = [], layout = [];
  for (const [i, { title, fps, nb_frames }] of rows.entries()) {
    const frames = samples[i];
    if (frames.at(-1) >= nb_frames) throw new Error('Missing sample frames in ' + title);
    const inputs = frames.map((_, j) => '[src' + i + '_' + j + ']');
    filters.push(`[${i}:v]setpts=PTS-STARTPTS,split=4${inputs.join('')}`);
    for (const [j, frame] of frames.entries()) {
      const time = frame / fps;
      const tile = '[tile' + i + '_' + j + ']';
      const chain = [
        'trim=start_frame=' + frame, 'trim=end_frame=1', 'setpts=PTS-STARTPTS',
        'scale=480:270:flags=lanczos', 'setsar=1', 'format=rgb24',
      ];
      if (labels) {
        chain.push('drawbox=x=0:y=ih-28:w=iw:h=28:color=0x090f16@0.90:t=fill',
          `drawtext=text='${title} | t=${time.toFixed(1)}s':fontsize=16:fontcolor=white:x=11:y=h-22`);
      }
      chain.push('drawbox=x=0:y=0:w=iw:h=ih:color=0x28343d:t=1');
      filters.push(inputs[j] + chain.join(',') + tile);
      tiles.push(tile);
      layout.push(j * 480 + '_' + i * 270);
    }
  }
  filters.push(tiles.join('') + 'xstack=inputs=24:shortest=1:layout=' + layout.join('|') + '[sheet]');
  return filters.join(';');
}

function main() {
  const args = { clipsDir: resolve(import.meta.dirname, '../../docs/media/clips'), out: resolve(import.meta.dirname, '../../playtest/contact_sheet.png') };
  for (const arg of process.argv.slice(2)) {
    const match = /^--(clipsDir|out)=(.+)$/.exec(arg);
    if (!match) throw new Error('Invalid option: ' + arg);
    args[match[1]] = resolve(match[2]);
  }
  if (!/\.png$/i.test(args.out)) throw new Error('Expected --out=<path.png>');
  const rows = names.map(([name, title]) => {
    const file = join(args.clipsDir, name + '.mp4');
    return { file, title, ...probe(file) };
  });
  console.table(rows.map(({ file, ...stats }) => stats));
  const labels = /\bdrawtext\s+V->V/.test(run(ffmpeg, ['-hide_banner', '-filters']));
  if (!labels) console.warn('FFmpeg has no drawtext filter. Using bordered frames.');
  mkdirSync(dirname(args.out), { recursive: true });
  const temp = args.out + '.' + process.pid + '.png';
  try {
    run(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-filter_complex_threads', '4',
      ...rows.flatMap(row => ['-threads', '2', '-i', row.file]),
      '-filter_complex', filterGraph(rows, labels), '-map', '[sheet]',
      '-frames:v', '1', '-c:v', 'png', '-update', '1', temp,
    ]);
    const png = readFileSync(temp);
    if (png.readUInt32BE(16) !== 1920 || png.readUInt32BE(20) !== 1620) throw new Error('Wrong sheet dimensions');
    renameSync(temp, args.out);
    console.log('Saved 1920x1620 contact sheet to ' + args.out);
  } finally {
    rmSync(temp, { force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
