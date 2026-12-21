import { BARS, BEAT, HIT_WINDOW, LEAD_IN, createChart, detectBeatPhase, nearestNote } from './aurora-rhythm-core.js';
import { midiToHz } from './aurora-core.js';

const KEYS = ['a', 'd', 'g', 'j', 'l'];
const PRACTICE_LENGTH = LEAD_IN + BARS.length * 4 * BEAT;
const LOOKAHEAD = 1.65;
const CHORUS = { start: 39.5, end: 55.7, bars: 8 };

export function createRhythmMode({ stringY, notes, hit, pitch, setActive, reduced }) {
  const $ = name => document.getElementById('rhythm-' + name);
  const opener = $('open'), dialog = $('setup'), overlay = $('overlay'), hud = $('hud');
  const rail = $('rail'), status = $('status'), score = $('score'), pause = $('pause');
  const layer = $('notes'), player = $('player'), song = $('song'), offset = $('offset');
  const demo = $('auto');
  const audioStatus = $('audio-status'), fileInput = $('file');
  const targets = KEYS.map(key => {
    const label = document.createElement('kbd');
    label.textContent = key.toUpperCase();
    rail.append(label);
    return label;
  });

  let run;
  let track;
  let audio;
  let trackGain;
  let lastRun = { mode: 'practice', automatic: false };
  const markers = new Map();

  for (const bar of BARS) {
    const row = document.createElement('li');
    row.textContent = Array.from({ length: 4 }, (_, beat) => {
      const first = KEYS[bar[beat * 2] - 1]?.toUpperCase() || '—';
      const second = KEYS[bar[beat * 2 + 1] - 1]?.toUpperCase();
      return second ? first + ' (' + second + ')' : first;
    }).join(' · ');
    $('sheet').append(row);
  }

  const stringIndex = lane => Math.round(lane * (notes() - 1) / (KEYS.length - 1));
  const clock = () => run.mode === 'song'
    ? Math.max(0, player.currentTime - Number(offset.value))
    : run.elapsed + (performance.now() - run.started) / 1000;

  function tone(midi, level, duration) {
    if (audio?.state !== 'running') return;
    const at = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = midiToHz(midi);
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + duration);
  }

  function softVoice(midi) {
    if (audio?.state !== 'running') return;
    const at = audio.currentTime;
    const voice = audio.createOscillator();
    const envelope = audio.createGain();
    voice.type = 'sawtooth';
    voice.frequency.value = midiToHz(midi - 12);
    envelope.gain.setValueAtTime(0.001, at);
    envelope.gain.linearRampToValueAtTime(0.014, at + 0.08);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + 0.56);
    voice.connect(envelope);
    for (const frequency of [660, 1080, 2450]) {
      const formant = audio.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.value = frequency;
      formant.Q.value = 4;
      envelope.connect(formant).connect(audio.destination);
    }
    voice.start(at);
    voice.stop(at + 0.57);
  }

  function playNote(lane, x) {
    const index = stringIndex(lane);
    hit(index, x);
    if (run.mode === 'practice' || run.automatic) tone(pitch(index), 0.08, 0.25);
    if (run.automatic && run.mode === 'practice' && run.played % 3 === 1) softVoice(pitch(index));
  }

  function updateScore() {
    score.textContent = run.automatic
      ? '自動示範 · ' + run.played + ' / ' + run.notes.length
      : run.score + ' 分 · ' + run.combo + ' 連擊';
  }

  function finish(message, completed = false) {
    if (!run) return;
    const { notes: chart, score: result, perfect, good, automatic, played } = run;
    if (run.mode === 'song') player.pause();
    run = undefined;
    markers.clear();
    layer.replaceChildren();
    overlay.hidden = true;
    pause.textContent = '再玩一次';
    const missed = completed ? ' · 漏拍 ' + (chart.length - perfect - good) : '';
    status.textContent = automatic
      ? message + ' · 示範 ' + played + ' 個音符'
      : message + ' · ' + result + ' 分' + missed;
  }

  function playAudio() {
    const session = run;
    player.play().catch(error => {
      if (run === session && error.name !== 'AbortError') finish('音檔無法播放');
    });
  }

  function start(mode, automatic = false) {
    if (mode === 'song' && song.disabled) return;
    if (mode === 'song' && automatic && player.duration < CHORUS.end) mode = 'practice';
    player.pause();
    if (mode === 'practice' || automatic || trackGain) {
      try {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (Context) {
          audio ??= new Context();
          audio.resume().catch(() => {});
          if (mode === 'song' && automatic && !trackGain) {
            const gain = audio.createGain();
            audio.createMediaElementSource(player).connect(gain).connect(audio.destination);
            trackGain = gain;
          }
        }
      } catch { /* Cues still work without audio. */ }
    }
    markers.clear();
    layer.replaceChildren();
    const startTime = automatic && mode === 'song' ? CHORUS.start : 0;
    const duration = mode === 'song'
      ? (automatic ? CHORUS.end : player.duration)
      : (automatic ? LEAD_IN + CHORUS.bars * 4 * BEAT : PRACTICE_LENGTH);
    const phase = mode === 'song' ? track.phase : 0;
    run = {
      mode, duration, notes: createChart({ phase, duration }).filter(note => note.time >= startTime), score: 0, combo: 0,
      perfect: 0, good: 0, automatic, played: 0, next: 0,
      started: performance.now(), elapsed: 0, paused: false, lastBeat: -1,
    };
    lastRun = { mode, automatic };
    dialog.close();
    hud.hidden = status.hidden = overlay.hidden = false;
    setActive(true);
    status.textContent = automatic
      ? (mode === 'song' ? '副歌示範 · 原曲小聲伴奏。' : '副歌示範 · 合成琴音與輕聲和聲。')
      : '音符到線上時，點光弦或按 A D G J L。';
    pause.textContent = '暫停';
    updateScore();
    pause.focus({ preventScroll: true });
    if (mode === 'song') {
      const volume = automatic ? 0.28 : 1;
      if (trackGain) trackGain.gain.value = volume;
      player.volume = trackGain ? 1 : volume;
      player.currentTime = startTime;
      playAudio();
    }
  }

  function setPaused(paused) {
    if (!run || run.paused === paused) return;
    if (run.mode === 'practice') {
      if (paused) run.elapsed = clock();
      else run.started = performance.now();
    } else if (paused) player.pause();
    else playAudio();
    run.paused = paused;
    pause.textContent = paused ? '繼續' : '暫停';
  }

  function exit() {
    finish('已退出節奏模式');
    hud.hidden = status.hidden = overlay.hidden = true;
    setActive(false);
    opener.focus({ preventScroll: true });
  }

  function press(lane, x) {
    if (!run || run.automatic || run.paused || lane < 0 || (run.mode === 'song' && (player.paused || player.seeking))) return;
    const match = nearestNote(run.notes, lane, clock());
    if (match) {
      const { note, result } = match;
      note.result = result;
      run[result]++;
      run.combo++;
      run.score += result === 'perfect' ? 100 : 65;
      playNote(lane, x);
    } else run.combo = 0;
    updateScore();
  }

  opener.addEventListener('click', () => {
    setPaused(true);
    dialog.showModal();
  });
  $('practice').addEventListener('click', () => start('practice'));
  song.addEventListener('click', () => start('song'));
  demo.addEventListener('click', () => start(song.disabled ? 'practice' : 'song', true));
  pause.addEventListener('click', () => run ? setPaused(!run.paused) : start(song.disabled ? 'practice' : lastRun.mode, lastRun.automatic));
  $('exit').addEventListener('click', exit);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  offset.addEventListener('input', () => { $('offset-value').value = Number(offset.value).toFixed(2) + ' 秒'; });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;
    if (run?.mode === 'song') finish('音檔已更換');
    if (track) URL.revokeObjectURL(track.url);
    track = { file, url: URL.createObjectURL(file), phase: 0 };
    song.disabled = demo.disabled = true;
    audioStatus.textContent = '正在讀取音檔…';
    player.src = track.url;
  });
  player.addEventListener('loadedmetadata', async () => {
    if (!track || player.currentSrc !== track.url) return;
    if (!Number.isFinite(player.duration) || player.duration < 4) {
      demo.disabled = false;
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
      } catch { /* Manual alignment remains available. */ }
    }
    if (selected !== track || player.error) return;
    selected.phase = phase ?? 0;
    song.disabled = demo.disabled = false;
    audioStatus.textContent = phase == null ? '音檔已就緒，可手動微調。' : '音檔已就緒，已自動對拍。';
  });
  player.addEventListener('error', () => {
    song.disabled = true;
    demo.disabled = false;
    audioStatus.textContent = '無法讀取音檔，請試試 MP3、M4A 或 WAV。';
    if (run?.mode === 'song') finish('音檔無法播放');
  });
  player.addEventListener('ended', () => { if (run?.mode === 'song') finish('練習完成', true); });

  if (new URLSearchParams(location.search).get('mode') === 'redred') dialog.showModal();

  return {
    get active() { return !hud.hidden; },
    get setupOpen() { return dialog.open; },
    pressAt(y, x) {
      const gaps = targets.map((_, lane) => Math.abs(stringY(stringIndex(lane)) - y));
      press(gaps.indexOf(Math.min(...gaps)), x);
    },
    pressKey(key, width) {
      if (key === 'escape') exit();
      else press(KEYS.indexOf(key), width * 0.22);
    },
    frame(width) {
      if (!run) return;
      for (const [lane, target] of targets.entries()) target.style.top = stringY(stringIndex(lane)) + 'px';
      if (run.paused || (run.mode === 'song' && (player.paused || player.seeking))) return;
      const time = clock();
      if (run.mode === 'practice' && time < run.duration) {
        const beat = Math.floor(time / BEAT);
        if (beat > run.lastBeat) {
          run.lastBeat = beat;
          tone(beat % 4 === 0 ? 93 : 86, 0.04, 0.065);
        }
      }
      const cutoff = run.automatic ? time : time - HIT_WINDOW;
      while (run.next < run.notes.length && run.notes[run.next].time <= cutoff) {
        const note = run.notes[run.next++];
        if (note.result) continue;
        if (run.automatic) {
          note.result = 'demo';
          run.played++;
          playNote(note.lane, width * 0.22);
        } else {
          note.result = 'miss';
          run.combo = 0;
        }
        updateScore();
      }
      if ((run.mode === 'practice' || run.automatic) && time >= run.duration) {
        finish(run.automatic ? '示範完成' : '練習完成', true);
        return;
      }
      const next = reduced && run.notes.find(note => !note.result && note.time >= time - HIT_WINDOW);
      for (const [note, marker] of markers) {
        if (!note.result && (!reduced || next === note)) continue;
        marker.remove();
        markers.delete(note);
      }
      for (const note of run.notes) {
        const ahead = note.time - time;
        if (ahead > LOOKAHEAD) break;
        if (note.result || (reduced && note !== next)) continue;
        let marker = markers.get(note);
        if (!marker) {
          marker = document.createElement('i');
          marker.className = 'rhythm-cue';
          layer.append(marker);
          markers.set(note, marker);
        }
        marker.style.left = (reduced ? 22 : 22 + 74 * ahead / LOOKAHEAD) + '%';
        marker.style.top = stringY(stringIndex(note.lane)) + 'px';
        marker.classList.toggle('is-upcoming', reduced && ahead > HIT_WINDOW);
      }
    },
  };
}
