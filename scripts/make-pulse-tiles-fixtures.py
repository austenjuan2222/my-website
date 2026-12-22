"""Generate self-made offline WAV fixtures for pulse-tiles acceptance.

No third-party audio, vocals, lyrics or commercial songs are used.
Only Python's standard library is required.
"""

from array import array
from math import exp, pi, sin
from pathlib import Path
import wave

OUT = Path(__file__).resolve().parent / "fixtures" / "pulse-tiles"
RATE = 16000


def render(duration, bpm, seed):
    period = 60 / bpm
    total = int(duration * RATE)
    values = []
    noise = seed
    peak = 0.0

    for i in range(total):
        t = i / RATE
        noise = (1103515245 * noise + 12345) & 0xFFFFFFFF
        random = noise / 0xFFFFFFFF * 2 - 1
        phase = t % period
        beat = int(t / period)

        kick = exp(-phase * 22) * sin(2 * pi * 65 * phase) * 0.50
        hat = exp(-(t % (period / 2)) * 105) * random * 0.055
        snare = exp(-phase * 26) * random * 0.16 if beat % 2 else 0.0

        pad = 0.0
        if beat >= 6 and (beat - 6) % 16 == 0:
            age = t - beat * period
            if 0 <= age < 1.4:
                pad = sin(2 * pi * 220 * age) * 0.20

        fade = min(1.0, i / (RATE * 0.02), (total - i) / (RATE * 0.02))
        value = (kick + hat + snare + pad) * max(0.0, fade)
        values.append(value)
        peak = max(peak, abs(value))

    scale = 0.85 / peak if peak else 1.0
    pcm = array("h", (int(max(-1.0, min(1.0, v * scale)) * 32767) for v in values))
    return pcm


def write_wav(name, pcm):
    path = OUT / name
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(RATE)
        wav.writeframes(pcm.tobytes())
    print(f"{name}\t{path.stat().st_size} bytes\t{len(pcm) / RATE:.3f}s")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    write_wav("selfmade-120bpm-18s.wav", render(18, 120, 20261222))
    write_wav("selfmade-80bpm-272s.wav", render(272, 80, 19800401))
    write_wav("selfmade-silent-5s.wav", array("h", [0]) * (5 * RATE))
    write_wav("selfmade-too-short-1s.wav", render(1, 120, 101))
    (OUT / "invalid-audio.bin").write_text("This is not an audio file.", encoding="utf-8")
    print("invalid-audio.bin\tcreated")


if __name__ == "__main__":
    main()
