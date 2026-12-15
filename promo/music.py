# Generates the promo soundtrack (36 s): ambient pad A - F#m - D - E, soft arpeggio,
# a click when the USB stick goes in, and a chime for the outro. Output: promo/music.wav
import numpy as np, wave, sys
SR = 44100; DUR = 36.0
t = np.arange(int(SR * DUR)) / SR
out = np.zeros_like(t)
def hz(n): return 440 * 2 ** ((n - 69) / 12)
chords = [(0, [45, 57, 61, 64, 69]), (9, [42, 54, 61, 66, 69]), (18, [38, 50, 57, 62, 66]), (27, [40, 52, 59, 64, 68])]
for i, (start, notes) in enumerate(chords):
    end = start + 9
    env = np.clip((t - start + 1.5) / 3.0, 0, 1) * np.clip((end + 1.5 - t) / 3.0, 0, 1)
    if i == 0: env = np.clip(t / 3.0, 0, 1) * np.clip((end + 1.5 - t) / 3.0, 0, 1)
    if i == 3: env = np.clip((t - start + 1.5) / 3.0, 0, 1) * np.clip((DUR - t) / 4.0, 0, 1)
    for n in notes:
        f = hz(n)
        v = sum(np.sin(2 * np.pi * f * k * t + k) / k ** 1.6 for k in range(1, 6))
        v *= 1 + 0.25 * np.sin(2 * np.pi * 0.18 * t + n)          # slow shimmer
        out += 0.045 * env * v
    # arpeggio plucks (start after the plug-in)
    if start >= 9 or True:
        arp = [notes[2] + 12, notes[3] + 12, notes[4] + 12, notes[3] + 12]
        for j in range(int(9 / 0.375)):
            ts = start + j * 0.375
            if ts < 7.6 or ts > 33.5: continue
            f = hz(arp[j % 4]); m = t >= ts; d = t[m] - ts
            out[m] += 0.05 * np.exp(-d * 5) * np.sin(2 * np.pi * f * d) * (1 - np.exp(-d * 200))
# whoosh 4.2-6 s (filtered noise swell)
rng = np.random.default_rng(1); noise = np.convolve(rng.standard_normal(len(t)), np.ones(40) / 40, 'same')
w = np.clip((t - 4.2) / 0.9, 0, 1) * np.clip((6.0 - t) / 0.9, 0, 1)
out += 0.12 * w * noise
# click when the stick goes in (7.5 s) + low thump
for ts, f, a, dec in [(7.5, 2400, .35, 90), (7.5, 90, .5, 14), (11.0, 1800, .12, 120), (11.15, 1800, .12, 120)]:
    m = t >= ts; d = t[m] - ts; out[m] += a * np.exp(-d * dec) * np.sin(2 * np.pi * f * d)
# outro chime
for k, n in enumerate([76, 81, 85, 88]):
    ts = 31.6 + k * 0.09; m = t >= ts; d = t[m] - ts
    out[m] += 0.07 * np.exp(-d * 1.6) * np.sin(2 * np.pi * hz(n) * d)
# simple stereo reverb-ish echo
L = out.copy(); R = out.copy()
for dl, g in [(0.23, .35), (0.41, .25), (0.67, .15)]:
    s = int(dl * SR); L[s:] += g * out[:-s]; R[int(s * 1.1):] += g * out[:-int(s * 1.1)]
st = np.stack([L, R], 1); st /= np.abs(st).max() / 0.85
with wave.open(sys.argv[1] if len(sys.argv) > 1 else 'music.wav', 'wb') as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((st * 32767).astype(np.int16).tobytes())
