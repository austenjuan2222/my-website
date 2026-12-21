import { BARS, BEAT, HIT_WINDOW, LEAD_IN, createChart, detectBeatPhase, nearestNote } from './aurora-rhythm-core.js';
import { midiToHz } from './aurora-core.js';

const $ = id => document.getElementById(id);
const keyCodes = ['KeyD', 'KeyF', 'Space', 'KeyJ', 'KeyK'];
const keyNames = ['D', 'F', '␣', 'J', 'K'];
const tones = [60, 62, 64, 67, 69];
const player = $('player');
const gameStatus = $('game-status');
const audioStatus = $('audio-status');
const songButton = $('song');
const practiceButton = $('practice');
const pauseButton = $('pause');
const offsetInput = $('offset');
const verdict = $('verdict');
const noteLayer = $('notes');
const keys = [...$('keys').querySelectorAll('button')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const lookahead = 1.65;
const practiceLength = LEAD_IN + BARS.length * 4 * BEAT;

let run;
let frame = 0;
let track;
let audio;
let noteOffset = 0;
const flashes = [];
const rendered = new Map();

for (const bar of BARS) {
  const line = document.createElement('li');
  const beats = [];
  for (let index = 0; index < bar.length; index += 2) {
    const key = keyNames[bar[index] - 1] || '—';
    const extra = keyNames[bar[index + 1] - 1];
    beats.push(extra ? `${key} (${extra})` : key);
  }
  line.textContent = beats.join(' · ');
  $('score-preview').append(line);
}

function tone(midi, level, duration = 0.13) {
  if (audio?.state !== 'running') return;
  const at = audio.currentTime;
  const oscillator = audio.createOscillator();
  const volume = audio.createGain();
  oscillator.frequency.value = midiToHz(midi);
  volume.gain.setValueAtTime(0.001, at);
  volume.gain.exponentialRampToValueAtTime(level, at + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.001, at + duration);
  oscillator.connect(volume).connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + duration);
}

function updateHud(time) {
  $('score').textContent = run.score;
  $('combo').textContent = run.combo;
  $('progress').textContent = `${Math.min(100, Math.floor(time / run.duration * 100))}%`;
}

function showVerdict(text) {
  verdict.textContent = text;
  run.verdictUntil = performance.now() + 550;
}

function paint(time) {
  const next = reduced.matches && run.notes.find(note => !note.result && note.time >= time - HIT_WINDOW);
  for (const [note, marker] of rendered) {
    if (note.result || note.time < time - HIT_WINDOW || note.time > time + lookahead || (next && note !== next)) {
      marker.remove();
      rendered.delete(note);
    }
  }
  for (const note of run.notes) {
    const ahead = note.time - time;
    if (ahead > lookahead) break;
    if (note.result || ahead < -HIT_WINDOW || (reduced.matches && note !== next)) continue;
    let marker = rendered.get(note);
    if (!marker) {
      marker = document.createElement('i');
      marker.className = 'rhythm-note';
      marker.style.left = `${10 + 20 * note.lane}%`;
      noteLayer.append(marker);
      rendered.set(note, marker);
    }
    marker.style.top = reduced.matches ? '82%' : `${82 * (1 - ahead / lookahead)}%`;
    marker.classList.toggle('is-upcoming', reduced.matches && ahead > HIT_WINDOW);
  }
}

function finish(message) {
  cancelAnimationFrame(frame);
  if (run.mode === 'song') player.pause();
  const { perfect, good, misses, score } = run;
  run = undefined;
  rendered.clear();
  noteLayer.replaceChildren();
  verdict.textContent = '';
  pauseButton.disabled = true;
  pauseButton.textContent = '暫停';
  gameStatus.textContent = `${message} · ${score} 分 · 完美 ${perfect} · 命中 ${good} · 漏拍 ${misses}`;
}

function complete() {
  const remaining = run.notes.filter(note => !note.result).length;
  run.misses += remaining;
  if (remaining) run.combo = 0;
  updateHud(run.duration);
  finish('練習完成');
}

const clock = () => run.mode === 'song'
  ? Math.max(0, player.currentTime - noteOffset)
  : run.elapsed + (performance.now() - run.started) / 1000;

function tick(now) {
  if (!run) return;
  frame = requestAnimationFrame(tick);
  if (run.paused) return;
  if (run.mode === 'song' && (player.paused || player.seeking)) return;
  const time = clock();
  if (run.mode === 'practice' && Math.floor(time / BEAT) > run.lastBeat) {
    run.lastBeat = Math.floor(time / BEAT);
    tone(run.lastBeat % 4 === 0 ? 93 : 86, 0.055, 0.07);
  }
  if (now > run.verdictUntil) verdict.textContent = '';
  for (const note of run.notes) {
    if (note.time >= time - HIT_WINDOW) break;
    if (note.result) continue;
    note.result = 'miss';
    run.combo = 0;
    run.misses++;
    showVerdict('漏拍');
  }
  if (run.mode === 'practice' && time >= run.duration) {
    complete();
    return;
  }
  updateHud(time);
  paint(time);
}

function start(mode) {
  cancelAnimationFrame(frame);
  if (mode === 'practice') player.pause();
  rendered.clear();
  noteLayer.replaceChildren();
  verdict.textContent = '';
  const duration = mode === 'song' ? player.duration : practiceLength;
  const phase = mode === 'song' ? track.phase : 0;
  run = {
    mode, duration, notes: createChart({ phase, duration }), score: 0, combo: 0, perfect: 0, good: 0, misses: 0,
    elapsed: 0, started: performance.now(), paused: false, lastBeat: -1, verdictUntil: 0,
  };
  updateHud(0);
  pauseButton.disabled = false;
  pauseButton.textContent = '暫停';
  gameStatus.textContent = mode === 'song' ? '跟著音符按鍵。' : '先聽四拍預備，再跟著音符按鍵。';
  keys[0].focus({ preventScroll: true });
  $('field').closest('.rhythm-game').scrollIntoView({ block: 'start' });
  if (mode === 'song') {
    player.currentTime = 0;
    playAudio();
  }
  frame = requestAnimationFrame(tick);
}

function playLane(lane) {
  clearTimeout(flashes[lane]);
  keys[lane].classList.add('is-hit');
  flashes[lane] = setTimeout(() => keys[lane].classList.remove('is-hit'), 115);
  if (!run || run.paused || (run.mode === 'song' && (player.paused || player.seeking))) return;
  const time = clock();
  const match = nearestNote(run.notes, lane, time);
  if (!match) {
    run.combo = 0;
    showVerdict('未命中');
    updateHud(time);
    return;
  }
  const { note, result } = match;
  note.result = result;
  run[result]++;
  run.combo++;
  run.score += result === 'perfect' ? 100 : 65;
  showVerdict(result === 'perfect' ? '完美' : '命中');
  updateHud(time);
  if (run.mode === 'practice') tone(tones[lane], 0.10);
}

keys.forEach((key, lane) => {
  key.addEventListener('pointerdown', event => {
    if (event.button === 0) playLane(lane);
  });
  key.addEventListener('click', event => {
    if (event.detail === 0) playLane(lane);
  });
});
addEventListener('keydown', event => {
  const lane = keyCodes.indexOf(event.code);
  if (!run || lane < 0 || event.altKey || event.metaKey || event.ctrlKey ||
    event.target.closest('input, select, textarea, [contenteditable=true]')) return;
  if (event.code === 'Space' && event.target.closest('button:not(#keys button), a, summary')) return;
  event.preventDefault();
  if (!event.repeat) playLane(lane);
});

practiceButton.addEventListener('click', () => {
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (Context) {
      audio ??= new Context();
      audio.resume().catch(() => {});
    }
  } catch { /* The chart can still be played without sound. */ }
  start('practice');
});

function setPaused(paused) {
  if (!run || run.paused === paused) return;
  if (run.mode === 'practice') {
    if (paused) run.elapsed = clock();
    else run.started = performance.now();
  }
  run.paused = paused;
  pauseButton.textContent = paused ? '繼續' : '暫停';
}

pauseButton.addEventListener('click', () => {
  if (!run) return;
  const paused = !run.paused;
  setPaused(paused);
  if (!paused) keys[0].focus({ preventScroll: true });
  if (run.mode === 'song') {
    if (paused) player.pause();
    else playAudio();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && run && !run.paused) pauseButton.click();
});

offsetInput.addEventListener('input', () => {
  noteOffset = Number(offsetInput.value);
  $('offset-value').value = `${noteOffset.toFixed(2)} 秒`;
});

function playAudio() {
  const session = run;
  player.play().catch(error => {
    if (run !== session || error.name === 'AbortError') return;
    finish('音檔無法播放，請重新選取或改用純節拍');
  });
}
const fileInput = $('track-file');
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (!file) return;
  if (run?.mode === 'song') finish('音檔已更換');
  if (track) URL.revokeObjectURL(track.url);
  track = { file, url: URL.createObjectURL(file), phase: 0 };
  songButton.disabled = true;
  audioStatus.textContent = '正在讀取音檔…';
  player.src = track.url;
});
player.addEventListener('loadedmetadata', async () => {
  if (!track || player.currentSrc !== track.url) return;
  if (!Number.isFinite(player.duration) || player.duration < 4) {
    audioStatus.textContent = '音檔太短，請選擇至少 4 秒的錄音。';
    return;
  }
  const selected = track;
  audioStatus.textContent = '正在分析節拍位置…';
  let phase = null;
  const Decoder = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (Decoder && player.duration <= 240 && selected.file.size <= 32 * 1024 * 1024) {
    try {
      const decoder = new Decoder(1, 1, 22050);
      const decoded = await decoder.decodeAudioData(await selected.file.arrayBuffer());
      phase = detectBeatPhase(decoded.getChannelData(0), decoded.sampleRate);
    } catch { /* Keep manual alignment available if decoding fails. */ }
  }
  if (selected !== track || player.error) return;
  selected.phase = phase ?? 0;
  songButton.disabled = false;
  audioStatus.textContent = phase == null
    ? '音檔已就緒。未找到明確拍點，可用下方滑桿微調。'
    : '音檔已就緒，已對齊偵測到的拍點。也可手動微調。';
});
player.addEventListener('error', () => {
  songButton.disabled = true;
  audioStatus.textContent = '無法讀取這個音檔，請試試 MP3、M4A 或 WAV。';
  if (run?.mode === 'song') finish('音檔無法播放');
});
player.addEventListener('ended', () => {
  if (run?.mode === 'song') complete();
});
songButton.addEventListener('click', () => start('song'));
