// Builds the video from the user's voice and the recorded clips (docs/video-script.md).
//   node demo/assemble.mjs [voice file]  → demo/out/necromancer.mp4
// The voice is one file with six parts separated by ~2 s pauses. Each part gets its picture:
//   1 title card · 2 home · 3 certificate · 4 plan · 5 spec · 6 Kiro (or the sandbox), then the end card.
// A clip longer than its part is sped up (at most 1.6x; the Kiro screen recording up to 12x as a timelapse)
// and then trimmed; a shorter one holds its last frame.
// Needs: ffmpeg/ffprobe, demo/raw/*.webm (node demo/record.mjs), demo/out/title.png and endcard.png.
// Optional: demo/raw/kiro.mp4, a cropped 1920x1080 screen recording of Kiro running the tombstone-badge tasks
// (gitignored; no name or path on screen). Without it part 6 uses the sandbox clip.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const D = new URL('./', import.meta.url).pathname;
const RAW = D + 'raw/', OUT = D + 'out/', TMP = D + 'out/tmp/';
mkdirSync(TMP, { recursive: true });

const ff = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
const V = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30'];
const PARTS = 6;
const END_HOLD = 2.5; // silent seconds on the end card after the last word

const voice = process.argv[2] ?? ['voice.m4a', 'voice.wav', 'voice.mp3', 'voice.aiff'].map((f) => RAW + f).find(existsSync);
if (!voice || !existsSync(voice)) throw new Error('Record the voice and save it as demo/raw/voice.m4a');

// 1) split the voice at its PARTS-1 longest pauses
const sd = execFileSync('sh', ['-c', 'ffmpeg -hide_banner -i "$0" -af silencedetect=noise=-38dB:d=0.9 -f null - 2>&1', voice]).toString();
const starts = [...sd.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, +m[1]));
const ends = [...sd.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
const total = dur(voice);
const silences = starts.map((s, i) => ({ s, e: ends[i] ?? total }));
const lead = silences[0] && silences[0].s < 0.05 ? Math.max(0, silences[0].e - 0.3) : 0; // drop dead air before the first word
const inner = silences.filter((g) => g.s > lead + 0.5 && g.e < total - 0.3);
if (inner.length < PARTS - 1 && !existsSync(voice.replace(/\.[^.]+$/, '.cuts.json'))) {
  throw new Error(`found ${inner.length} pauses, need ${PARTS - 1}. Leave about 2 seconds of silence between parts.`);
}
// <voice>.cuts.json (optional): hand-set part boundaries for a voice whose pauses are too short to find,
// {"cuts": [5 seconds], "closing": second where "Necromancer. Every repo dies..." starts}
const cutsFile = voice.replace(/\.[^.]+$/, '.cuts.json');
const given = existsSync(cutsFile) ? JSON.parse(readFileSync(cutsFile, 'utf8')) : null;
const cuts = given ? given.cuts.map((t) => ({ s: t, e: t }))
  : [...inner].sort((a, b) => (b.e - b.s) - (a.e - a.s)).slice(0, PARTS - 1).sort((a, b) => a.s - b.s);
const bounds = [lead, ...cuts.map((g) => (g.s + g.e) / 2), total];
const parts = bounds.slice(1).map((b, i) => b - bounds[i]);
console.log('voice parts (s):', parts.map((p) => p.toFixed(1)).join(' | '), '  total', (total - lead).toFixed(1));

// 2) one picture per part
const still = (png, seconds, out) => {
  ff('-loop', '1', '-t', seconds.toFixed(3), '-i', png, '-vf', 'scale=1920:1080,fade=t=in:st=0:d=0.6', ...V, out);
  return out;
};
// fit a recorded clip (minus its white first frames) to `d` seconds.
// keepEnd: the clip's payoff is its last frames (a certificate appearing), so any leftover is cut from the start
const SKIP = 1.8, MAX_SPEED = 1.6, XF = 0.4;
const fit = (name, d, out, { keepEnd = false, maxSpeed = MAX_SPEED } = {}) => {
  let src = TMP + name + '.mp4';
  const mp4 = RAW + name + '.mp4'; // a ready-made recording: no white first frames to skip
  const skip = existsSync(mp4) ? 0 : SKIP;
  if (skip) ff('-ss', String(skip), '-i', RAW + name + '.webm', ...V, '-an', src);
  else ff('-i', mp4, ...V, '-an', src);
  let s = dur(src);
  // still too long at full speed: first cut from the span record.mjs marked as skippable, with a crossfade
  const marksFile = RAW + name + '.json';
  const m = existsSync(marksFile) ? JSON.parse(readFileSync(marksFile, 'utf8')) : {};
  const excess = s - d * maxSpeed;
  if (excess > 0.2 && m.cutFrom != null && m.cutTo != null) {
    const from = m.cutFrom - skip, span = m.cutTo - m.cutFrom;
    const r = Math.min(excess, span - XF);
    if (r > 0.2) {
      const x = from + (span - r) / 2; // remove [x, x + r], keep both ends of the span
      const cut = TMP + name + '-cut.mp4';
      ff('-i', src, '-filter_complex',
        `[0:v]split[p][q];[p]trim=0:${(x + XF / 2).toFixed(3)},setpts=PTS-STARTPTS[a];`
        + `[q]trim=start=${(x + r - XF / 2).toFixed(3)},setpts=PTS-STARTPTS[b];`
        + `[a][b]xfade=transition=fade:duration=${XF}:offset=${(x - XF / 2).toFixed(3)}[v]`,
        '-map', '[v]', ...V, cut);
      console.log(`  ${name}: cut ${r.toFixed(1)}s from the marked span`);
      src = cut; s = dur(src);
    }
  }
  const speed = Math.min(maxSpeed, Math.max(1, s / d));
  const over = Math.max(0, s - d * speed); // source seconds that still don't fit
  const head = keepEnd ? over : 0;
  const pad = Math.max(0, d - s / speed) + 0.1;
  ff('-i', src, '-vf', `trim=start=${head.toFixed(3)},setpts=PTS-STARTPTS,setpts=PTS/${speed.toFixed(4)},`
    + `tpad=stop_mode=clone:stop_duration=${pad.toFixed(3)},trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS`, ...V, '-an', out);
  if (speed > 1) console.log(`  ${name}: ${s.toFixed(1)}s clip sped up ${speed.toFixed(2)}x for a ${d.toFixed(1)}s part`);
  if (over > 0.3) console.log(`  ${name}: ${keepEnd ? 'first' : 'last'} ${over.toFixed(1)}s of the clip cut; a longer spoken part would keep it`);
  return out;
};

// part 6: Kiro (or the sandbox) for its first sentences, then the end card for "Necromancer. Every repo dies. Some come back."
const kiro = existsSync(RAW + 'kiro.mp4');
const endPart = given?.closing ? total - given.closing : Math.min(4.5, parts[5] * 0.45);
const pics = [
  still(OUT + 'title.png', parts[0], TMP + 'p1.mp4'),
  fit('home', parts[1], TMP + 'p2.mp4', { keepEnd: true }),
  fit('certificate', parts[2], TMP + 'p3.mp4'),
  fit('plan', parts[3], TMP + 'p4.mp4'),
  fit('spec', parts[4], TMP + 'p5.mp4'),
  kiro ? fit('kiro', parts[5] - endPart, TMP + 'p6.mp4', { keepEnd: true, maxSpeed: 12 })
    : fit('sandbox', parts[5] - endPart, TMP + 'p6.mp4', { keepEnd: true }),
  still(OUT + 'endcard.png', endPart + END_HOLD, TMP + 'p7.mp4'),
];

// 3) join the pictures and lay the voice under them
writeFileSync(TMP + 'list.txt', pics.map((p) => `file '${p}'`).join('\n'));
ff('-f', 'concat', '-safe', '0', '-i', TMP + 'list.txt', '-c', 'copy', TMP + 'video.mp4');
const vd = dur(TMP + 'video.mp4');
ff('-i', TMP + 'video.mp4', '-ss', lead.toFixed(3), '-i', voice,
  '-filter_complex', '[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad[a]', '-map', '0:v', '-map', '[a]',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', vd.toFixed(3), '-movflags', '+faststart', OUT + 'necromancer.mp4');
const final = dur(OUT + 'necromancer.mp4');
console.log(`wrote demo/out/necromancer.mp4  ${final.toFixed(1)} s ${final > 170 ? '(OVER 2:50, cut part 4 first)' : '(under 2:50)'}`);
