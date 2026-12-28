"""Barney's surprise songs (app/src/songs). Our own tunes, played with FluidR3 (MIT) and spoken by Kokoro-82M (Apache 2.0).
Needs: fluidsynth, fluid-soundfont-gm, ffmpeg; numpy, scipy, mido, kokoro-onnx; and in $KOKORO the files onnx/model.onnx (as model.onnx) and
voices/<name>.bin from huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX.
Run: python3 make-songs.py <out folder> [message salsa theme kraken shoppe pillage gunning]. For each song: an MP3 to listen to, the app's .ogg, and Barney's words with their times,
which go in app/src/songs/lines.json."""
import json, os, subprocess, sys, tempfile
import numpy as np, mido
from scipy.io import wavfile
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve
SR = 44100; OUT = sys.argv[1]; TMP = tempfile.mkdtemp(); SF = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
rng = np.random.default_rng(7)
N = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}; N["Bb"] = 10; N["Eb"] = 3
def m(s): return N[s[:-1]] + 12 * (int(s[-1]) + 1)

class Song:
    """Notes in beats; each track is (program, volume, pan) and drums are on channel 9."""
    def __init__(s, bpm): s.bpm, s.ev, s.ch = bpm, [], {}
    def track(s, name, prog, vol=100, pan=64, rev=40):
        c = 9 if name == "drums" else [i for i in range(16) if i != 9][len([k for k in s.ch if k != "drums"])]
        s.ch[name] = c
        for t, a, b in ((0, 7, vol), (0, 10, pan), (0, 91, rev)): s.ev.append((0, 0, mido.Message("control_change", channel=c, control=a, value=b)))
        if c != 9: s.ev.append((0, 0, mido.Message("program_change", channel=c, program=prog)))
    def n(s, name, note, at, dur, vel=90, loose=0.012):
        c = s.ch[name]; k = m(note) if isinstance(note, str) else note
        at = max(0, at + rng.normal(0, loose)); vel = int(np.clip(vel + rng.normal(0, 4), 1, 127))
        s.ev += [(at, 2, mido.Message("note_on", channel=c, note=k, velocity=vel)), (at + dur, 1, mido.Message("note_off", channel=c, note=k))]
    def render(s, seconds, gain=0.6):
        f = mido.MidiFile(ticks_per_beat=960); t = mido.MidiTrack(); f.tracks.append(t)
        t.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(s.bpm))); last = 0
        for at, _, msg in sorted(s.ev, key=lambda e: (e[0], e[1])):
            k = round(at * 960); t.append(msg.copy(time=k - last)); last = k
        t.append(mido.MetaMessage("end_of_track", time=960 * 8)); f.save(TMP + "/a.mid")
        subprocess.run(["fluidsynth", "-ni", "-q", "-g", str(gain), "-r", str(SR), "-F", TMP + "/a.wav", SF, TMP + "/a.mid"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        a = wavfile.read(TMP + "/a.wav")[1].astype(float) / 32768; L = int(seconds * SR)
        return np.pad(a, ((0, max(0, L - len(a))), (0, 0)))[:L]

KOKORO = os.environ.get("KOKORO", "/tmp/kokoro"); _k = None
def clear(text, up=1.08, speed=.76, voice="am_puck"):
    """Barney speaking: slow and clear, only a little squeaky. `up` makes him smaller."""
    global _k
    if _k is None:
        from kokoro_onnx import Kokoro
        names = ("am_puck", "am_fenrir", "am_michael", "em_alex")
        np.savez(TMP + "/voices.npz", **{n: np.fromfile(f"{KOKORO}/{n}.bin", np.float32).reshape(-1, 1, 256) for n in names}); _k = Kokoro(KOKORO + "/model.onnx", TMP + "/voices.npz")
    v, r = _k.create(text, voice=voice, speed=speed, lang="es" if voice[0] == "e" else "en-us")
    v = resample_poly(v.astype(float), SR, int(r * up)); on = np.where(np.abs(v) > .012)[0]; v = v[max(0, on[0] - 400):on[-1] + 900]
    v = np.tanh(v / np.abs(v).max() * 1.6); return v / np.abs(v).max()
WORDS = []
def words(text, at, v): WORDS.append({"at": round(float(at), 2), "to": round(float(at + len(v) / SR), 2), "text": text})
def put(mix, v, at, gain=0.5, pan=0.0):
    i = int(at * SR); v = v[:len(mix) - i]; a = (pan + 1) * np.pi / 4
    mix[i:i + len(v), 0] += v * gain * np.cos(a) * 1.41; mix[i:i + len(v), 1] += v * gain * np.sin(a) * 1.41
def room(x, secs=1.2, wet=0.25, low=5000):
    n = int(secs * SR); t = np.arange(n) / SR; sos = butter(2, low, fs=SR, output="sos"); out = x.copy()
    for c in (0, 1):
        ir = sosfilt(sos, rng.normal(size=n)) * np.exp(-6.9 * t / secs); ir /= np.sqrt((ir ** 2).sum())
        out[:, c] += wet * fftconvolve(x[:, c], ir)[:len(x)]
    return out
def save(name, x, fade=0.6):
    k = int(fade * SR); x[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.5
    x = np.tanh(x / np.abs(x).max() * 1.3); x = x / np.abs(x).max() * 0.84
    wavfile.write(TMP + "/o.wav", SR, (x * 32767).astype(np.int16))
    # All three equally loud, close to what music players use
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", TMP + "/o.wav", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-b:a", "160k", f"{OUT}/{name}.mp3"], check=True)
    short = {"1": "secret", "2": "salsa", "3": "theme", "4": "kraken", "5": "shoppes", "6": "pillage", "7": "gunning"}[name[0]]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{OUT}/{name}.mp3", "-map_metadata", "-1", "-c:a", "libopus", "-b:a", "72k", f"{OUT}/{short}.ogg"], check=True)
    json.dump(WORDS, open(f"{OUT}/{short}.json", "w"))

def theme():
    """The Barnacle theme: a stomping 6/8 shanty in D minor on concertina and fiddle, the crew shouts the name."""
    s = Song(118); e = 1 / 3
    for t in (("squeeze", 21, 100, 52, 45), ("fiddle", 40, 84, 84, 60), ("bass", 32, 118, 64, 20), ("guitar", 24, 78, 36, 35), ("crew", 52, 92, 64, 80), ("whistle", 72, 66, 96, 70), ("drums", 0, 112, 64, 40)): s.track(*t)
    A = ["D5 2 D5 1 F5 2 D5 1", "E5 2 C5 1 G4 3", "A4 1 D5 1 E5 1 F5 2 G5 1", "A5 3 E5 3"]
    B = ["F5 2 F5 1 D5 2 Bb4 1", "C5 1 F5 1 G5 1 A5 2 F5 1", "G5 1 F5 1 E5 1 C#5 2 E5 1", "D5 3 D5 3"]
    chords = {"Dm": ("D2", "A2", ["D4", "F4", "A4"]), "C": ("C2", "G2", ["C4", "E4", "G4"]), "A": ("A1", "E2", ["C#4", "E4", "A4"]),
              "Bb": ("Bb1", "F2", ["D4", "F4", "Bb4"]), "F": ("F2", "C2", ["C4", "F4", "A4"]), "Gm": ("G2", "D2", ["D4", "G4", "Bb4"])}
    prog = ["Dm", "C", "Dm", "A", "Bb", "F", ("Gm", "A"), "Dm", "Bb", "F", ("Gm", "A")]
    for b, bar in enumerate(A + B + B[:3]):
        at = b * 2; big = b >= 8; it = bar.split()
        for note, d in zip(it[::2], it[1::2]):
            d = int(d) * e; k = m(note)
            s.n("squeeze", k, at, d * .85, 96); s.n("squeeze", k - 12, at, d * .8, 66)
            if b >= 4: s.n("fiddle", k, at, d * .95, 92)
            if big: s.n("whistle", k + 12, at, d * .9, 84); s.n("crew", k - 12, at, d, 96)
            at += d
        c = prog[b]; two = c if isinstance(c, tuple) else (c, c)
        for h in (0, 1):
            lo, fifth, tri = chords[two[h]]; x = b * 2 + h
            s.n("bass", fifth if h and two[0] == two[1] else lo, x, .6, 108)
            for o in (e, 2 * e):
                for q in tri: s.n("guitar", q, x + o, .22, 72 if o == e else 82, .006)
            s.n("drums", 36, x, .2, 112 if h == 0 else 84)
            if h: s.n("drums", 39, x, .2, 96); s.n("drums", 38, x, .2, 60)
            for o in (0, e, 2 * e): s.n("drums", 54, x + o, .1, 62 if o == 0 else 40)
    end = 22
    for x, last in ((end, 0), (end + 1, 0), (end + 2, 1)):       # BAR - NA - CLE!
        d = 1.6 if last else .45
        for q in ["D4", "F4", "A4", "D5"]: s.n("squeeze", q, x, d, 112); s.n("crew", q, x, d, 108)
        for q in ["D5", "A5"]: s.n("fiddle", q, x, d, 104)
        s.n("bass", "D2", x, d, 118); s.n("drums", 36, x, .2, 122); s.n("drums", 39, x, .2, 116); s.n("drums", 38, x, .2, 100)
    s.n("drums", 49, end + 2, 1, 105); s.n("drums", 57, 0, 1, 70)
    b = 60 / 118; x = s.render(end * b + 3.6); peak = np.abs(x).max(); x /= peak
    x[int(end * b * SR):] *= .5
    for voice, up, pan in (("am_puck", 1.1, 0), ("am_fenrir", .95, -.6), ("am_michael", 1.0, .6), ("am_puck", 1.25, .3)):
        w = clear("Barnacle!", up, .62, voice); put(x, w, end * b + .02, .8 if voice == "am_puck" and up == 1.1 else .33, pan)
        if up == 1.1: words("BARNACLE!", end * b, w)
    save("3 Barnacle theme", room(x, 1.1, .16))

def salsa():
    """Barney's salsa: A minor, 2-3 clave, piano montuno, bass that lands early, trumpets, and Barney joining in."""
    bpm = 188; s = Song(bpm)
    for t in (("piano", 0, 98, 50, 35), ("bass", 33, 120, 64, 15), ("tp1", 56, 96, 80, 50), ("tp2", 56, 84, 96, 50), ("bone", 57, 88, 40, 45), ("drums", 0, 118, 64, 35)): s.track(*t)
    P = {"Am": ["A3", "C4", "E4"], "Dm": ["A3", "D4", "F4"], "E": ["G#3", "B3", "E4"], "E7": ["G#3", "D4", "E4"]}
    prog = ["Am", "Dm", "E7", "Am"] * 2; roots = {"Am": ("A1", "E2"), "Dm": ("D2", "A1"), "E7": ("E2", "B1")}
    for b in range(8):
        t = b * 4; c = prog[b]; lo, mid, hi = (m(q) for q in P[c]); nxt = prog[(b + 1) % 8]
        # montuno: on the beat in the "2" bar, then all between the beats
        pat = [(0, (lo, hi)), (1, (lo, hi)), (1.5, (mid,)), (2.5, (lo, hi)), (3.5, (mid,))] if b % 2 == 0 else [(.5, (lo, hi)), (1.5, (mid,)), (2.5, (lo, hi)), (3, (mid,)), (3.5, (lo, hi))]
        for o, ks in pat:
            for k in ks: s.n("piano", k + 12, t + o, .42, 98, .008); s.n("piano", k + 24, t + o, .42, 88, .008)
        r, f = roots[c]
        if b == 0: s.n("bass", r, 0, 1.3, 112)
        s.n("bass", f, t + 1.5, 1.3, 104); s.n("bass", roots[nxt][0], t + 3, 1.4, 114)   # the next chord, one beat early
        for o in ((1, 2) if b % 2 == 0 else (0, 1.5, 3)): s.n("drums", 75, t + o, .1, 112, .004)                 # clave
        for o, k, v in ((0, 62, 58), (.5, 62, 40), (1, 62, 104), (1.5, 62, 44), (2, 62, 58), (2.5, 62, 40), (3, 63, 96), (3.5, 63, 102)): s.n("drums", k, t + o, .1, v, .006)   # conga
        for o in range(4): s.n("drums", 56, t + o, .1, 84 if o % 2 == 0 else 58, .005)                          # bell
        for o in np.arange(0, 4, .5): s.n("drums", 70, t + o, .1, 66 if o % 1 else 48, .005)                    # maracas
    s.n("drums", 65, -0 + 3.5, .1, 100)
    lead = [(16, "E5", .4), (16.5, "E5", .4), (17.5, "A5", .9), (18.5, "G5", .4), (19, "E5", .8), (20.5, "F5", .4), (21, "A5", .4), (21.5, "F5", .4), (22.5, "D5", 1.2),
            (24, "E5", .4), (24.5, "E5", .4), (25.5, "G#5", .9), (26.5, "B5", .4), (27, "G#5", .8), (28.5, "A5", .4), (29, "B5", .4), (29.5, "C6", .4), (30.5, "A5", 1.0)]
    low = {"E5": "C5", "A5": "E5", "G5": "D5", "F5": "D5", "D5": "A4", "G#5": "E5", "B5": "G#5", "C6": "A5"}
    for at, q, d in lead: s.n("tp1", q, at, d, 108); s.n("tp2", low[q], at, d, 98); s.n("bone", m(low[q]) - 12, at, d, 98)
    for at, q in ((7, "E5"), (7.5, "E5"), (14.5, "E5"), (15, "G#5"), (15.5, "B5")): s.n("tp1", q, at, .35, 100); s.n("bone", m(q) - 12, at, .35, 92)
    for i in range(4): s.n("drums", 66 if i > 1 else 65, 15 + i / 4, .1, 84 + 9 * i, .003)                         # timbale fill
    for at in (32, 33, 33.5, 34.5):                                                                             # cha, cha-cha, CHA!
        d = 1.3 if at == 34.5 else .32
        for tr, ks in (("piano", ["A3", "E4", "A4", "C5", "E5", "A5"]), ("tp1", ["A5"]), ("tp2", ["E5"]), ("bone", ["C4"]), ("bass", ["A1"])):
            for q in ks: s.n(tr, q, at, d, 118, .004)
        for k in (36, 65, 56, 75): s.n("drums", k, at, .1, 116, .003)
    s.n("drums", 49, 34.5, 1, 110)
    b = 60 / bpm; x = s.render(34.5 * b + 2.6); x /= np.abs(x).max()
    x, _ = speak(x, [("Dance, Barney! Dance!", 6.4 * b), ("Baila, baila!", 13.6 * b, 1.08, "em_alex"), ("Barnacle!", 35.7 * b)], .3, 1)
    save("2 Barney salsa", room(x, .9, .12))

def message():
    """Barney's secret message: cheesy elevator music, a voice that insists there's no message, and then the message."""
    bpm = 126; s = Song(bpm); b = 60 / bpm; L = 17
    for t in (("uke", 24, 92, 44, 30), ("glock", 9, 84, 84, 45), ("bass", 32, 108, 64, 15), ("organ", 16, 40, 70, 30), ("drums", 0, 92, 64, 25)): s.track(*t)
    prog = [("C2", "G2", "C4 E4 G4 A4"), ("A1", "E2", "C4 E4 G4 A4"), ("D2", "A1", "C4 D4 F4 A4"), ("G1", "D2", "B3 D4 F4 A4")]
    tune = [(0, "E5"), (.5, "G5"), (1.5, "A5"), (2, "G5"), (3, "E5"), (4, "C5"), (4.5, "E5"), (5.5, "G5"), (6, "E5"), (8, "F5"), (8.5, "A5"), (9.5, "C6"), (10, "A5"), (11, "F5"), (12, "B5"), (12.5, "A5"), (13.5, "G5"), (14, "D5")]
    for bar in range(7):
        t = bar * 4; r, f, ch = prog[bar % 4]
        for o, q in ((0, r), (1.5, f), (2, f), (3.5, r)): s.n("bass", q, t + o, .45, 100)
        for o in (0, 1, 1.5, 2.5, 3.5):
            for q in ch.split(): s.n("uke", q, t + o, .3, 78)
        for q in ch.split(): s.n("organ", q, t, 3.8, 60)
        for o in np.arange(0, 4, .5): s.n("drums", 70, t + o, .1, 58 if o % 1 else 42)
        for o in (0, 1.5, 3): s.n("drums", 37, t + o, .1, 64)
    for rep in (0, 16):
        for at, q in tune:
            if rep + at < 28: s.n("glock", q, rep + at, .6, 92)
    x = s.render(L); x /= np.abs(x).max()
    v = np.zeros_like(x); at = .35; marks = {}
    def talk(name, text, gap, gain=.9, **k):
        nonlocal at
        w = clear(text, **k); put(v, w, at, gain); words(text, at, w); marks[name] = (at, at + len(w) / SR); at += len(w) / SR + gap
    talk("hello", "Hello! This is a normal song.", .5)
    talk("none", "There is no secret message.", .75)
    talk("best", "Barnacle is the best!", .45, gain=1.0, up=1.0)
    talk("tell", "Tell your friends!", .36)
    talk("see", "See? Totally normal.", .4)
    talk("bye", "Okay, back to your music! Bye!", .1)
    # the music stops dead for the message and comes back as if nothing happened
    stop, back = marks["best"][0] - .62, marks["tell"][1] + .12
    t = np.arange(len(x)) / SR; duck = np.ones(len(x))
    for a0, a1 in marks.values(): duck[(t > a0 - .08) & (t < a1 + .05)] = .24
    k = int(.03 * SR); duck = np.convolve(duck, np.ones(k) / k, "same"); gate = np.convolve(((t < stop) | (t > back)).astype(float), np.ones(300) / 300, "same")
    x *= (duck * gate * .95)[:, None]
    # a boom, home-made: a falling low note with a click
    n = int(1.5 * SR); u = np.arange(n) / SR; f = 48 + 110 * np.exp(-u * 16)
    boom = np.tanh(2.4 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u * 5)); boom[:200] += rng.normal(size=200) * .3
    fx = np.zeros_like(x); put(fx, boom, stop, .75)
    # the message itself echoes
    e = v.copy(); a0, a1 = (int(q * SR) for q in marks["best"]); e[:a0] = 0; e[a1:] = 0
    for i, g in ((1, .22), (2, .1)): d = int(.24 * i * SR); fx[d:] += e[:-d] * g
    d = Song(150); d.track("glock", 9, 110, 64, 50); d.track("uke", 24, 110, 58, 40)
    for j, q in enumerate("G5 C6".split()): d.n("glock", q, j * .5, 1, 110, 0)
    for j, q in enumerate("C4 E4 G4 C5".split()): d.n("uke", q, .5 + j * .04, 1.5, 108, 0)
    end = marks["bye"][1] + .05; x[int(end * SR):] = 0
    r = d.render(1.6); put(fx, (r / np.abs(r).max()).mean(1), end, .7)
    x = (x + v + room(fx, .7, .12))[:int((end + 1.5) * SR)]
    save("1 Barney secret message", x, .3)

# ---------- The themed ones ----------
def speak(x, lines, low=.3, music=.9):
    """Puts Barney's lines (text, second, squeak) over the music, which goes down while he talks."""
    t = np.arange(len(x)) / SR; duck = np.ones(len(x)); v = np.zeros_like(x); marks = {}
    for text, at, *more in lines:
        w = clear(text, *([more[0], .8, more[1]] if len(more) > 1 else more)); put(v, w, at, .9); words(text, at, w); marks[text] = (round(at, 2), round(at + len(w) / SR, 2))
        duck[(t > at - .06) & (t < marks[text][1] + .05)] = low
    k = int(.03 * SR); return x * (np.convolve(duck, np.ones(k) / k, "same") * music)[:, None] + v, marks
def boom(secs=1.4, fall=4.0, low=45):
    n = int(secs * SR); u = np.arange(n) / SR; f = low + 120 * np.exp(-u * 18)
    b = np.tanh(2.6 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u * fall)); crack = rng.normal(size=n) * np.exp(-u * 11) * .55
    return b + sosfilt(butter(2, 2600, fs=SR, output="sos"), crack)
def coin(k=0):
    """Two quick high rings."""
    n = int(.5 * SR); u = np.arange(n) / SR; o = np.zeros(n)
    for d, f in ((0, 1568), (.07, 2093)):
        q = np.clip(u - d, 0, None); o += (u >= d) * np.exp(-q * 11) * (np.sin(2 * np.pi * f * 2 ** (k / 12) * q) + .4 * np.sin(2 * np.pi * f * 2.76 * 2 ** (k / 12) * q))
    return o / np.abs(o).max()
def till():
    """A cash register: clunk, then the bell."""
    n = int(1.1 * SR); u = np.arange(n) / SR; o = sosfilt(butter(2, [300, 3000], "band", fs=SR, output="sos"), rng.normal(size=n)) * np.exp(-u * 45) * 2
    q = np.clip(u - .11, 0, None)
    for f, a in ((2350, 1), (4710, .5), (6240, .3)): o += (u >= .11) * a * np.exp(-q * 5) * np.sin(2 * np.pi * f * q)
    return o / np.abs(o).max()
def norm(x): return x / np.abs(x).max()
def outro(kind="uke"):
    d = Song(150); d.track("glock", 9, 110, 64, 50); d.track("uke", 24, 110, 58, 40)
    for j, q in enumerate("G5 C6".split()): d.n("glock", q, j * .5, 1, 110, 0)
    for j, q in enumerate("C4 E4 G4 C5".split()): d.n("uke", q, .5 + j * .04, 1.5, 108, 0)
    return norm(d.render(1.6)).mean(1)

def kraken():
    """Kraken: enormous film music that keeps growing, a worried Barney, and then he wants to keep it."""
    bpm = 152; b = 60 / bpm; s = Song(bpm)
    for t in (("cello", 42, 112, 54, 45), ("bass", 43, 116, 70, 35), ("timp", 47, 118, 64, 45), ("horn", 60, 104, 44, 60), ("brass", 61, 100, 84, 50), ("choir", 52, 104, 64, 80), ("organ", 19, 70, 64, 70), ("str", 48, 88, 74, 60), ("drums", 0, 112, 64, 50)): s.track(*t)
    chords = [("D2", "D4 F4 A4"), ("D2", "D4 F4 A4"), ("Bb1", "D4 F4 Bb4"), ("Eb2", "Eb4 G4 Bb4"), ("G1", "D4 G4 Bb4"), ("A1", "C#4 E4 A4")]
    mel = ["D4 3 F4 1", "E4 2 D4 2", "F4 3 Bb4 1", "A#4 1 G4 1 Eb4 2", "G4 2 Bb4 1 D5 1", "C#5 4"]
    for i, (lo, ch) in enumerate(chords):
        t = i * 4; g = 70 + i * 9
        for j, o in enumerate((0, 0, 1, 0, 0, 3, 1, 0)):
            for tr, up in (("cello", 12), ("bass", 0)): s.n(tr, m(lo) + up + o, t + j / 2, .38, min(120, g + (14 if j in (0, 3, 6) else 0)))
        for o in (0, 1.5, 3): s.n("timp", m(lo) + 12, t + o, .5, min(122, g + 12)); s.n("drums", 36, t + o, .2, min(120, g))
        for q in ch.split():
            if i > 0: s.n("choir", q, t, 3.9, min(118, g)); s.n("str", m(q) + 12, t, 3.9, g - 6)
            if i > 1: s.n("organ", q, t, 3.9, g)
            if i > 2:
                for o in (0, 1.5, 3): s.n("brass", q, t + o, .5, min(120, g))
        at = t; it = mel[i].split()
        for q, d in zip(it[::2], it[1::2]):
            s.n("horn", q, at, int(d), min(120, g + 14)); s.n("horn", m(q) - 12, at, int(d), min(120, g))
            if i > 3: s.n("str", m(q) + 12, at, int(d), 112)
            at += int(d)
    for j in range(16): s.n("drums", 38, 20 + j / 4, .1, 40 + 5 * j, .004)
    s.n("drums", 49, 0, 1, 80); s.n("drums", 49, 12, 1, 100)
    for q in "D2 A2 D3 A3 D4 F4 A4 D5".split(): s.n("brass", q, 24, .5, 122, 0); s.n("organ", q, 24, .5, 120, 0); s.n("choir", q, 24, .5, 118, 0)
    end = 24 * b; x = norm(s.render(15)); t = np.arange(len(x)) / SR
    x *= np.interp(t, [end + .5, end + 1.0], [1, 0])[:, None]; put(x, boom(), end, .8)
    x, mk = speak(x, [("Captain? What is that?", 1.7), ("It has too many arms!", 5.6), ("Captain, can we keep it?", end + 1.4, 1.12)], .2, 1)
    stop = list(mk.values())[-1][1]; fx = np.zeros_like(x); put(fx, outro(), stop + .05, .7)
    save("4 Kraken", room(x + fx, 1.4, .14)[:int((stop + 1.6) * SR)], .3)

def shoppe():
    """Shoppes: a ragtime piano, coins and the till, and a salesman who doesn't do refunds."""
    bpm = 206; b = 60 / bpm; s = Song(bpm)
    for t in (("piano", 3, 112, 54, 30), ("tuba", 58, 104, 70, 20), ("clar", 71, 82, 88, 40), ("banjo", 105, 70, 36, 25), ("drums", 0, 92, 64, 25)): s.track(*t)
    C = {"C": ("C2", "G1", "E4 G4 C5"), "A7": ("A1", "E2", "C#4 G4 A4"), "D7": ("D2", "A1", "C4 F#4 A4"), "G7": ("G1", "D2", "B3 F4 G4"), "F": ("F1", "C2", "A3 C4 F4"), "Fm": ("F1", "C2", "G#3 C4 F4")}
    prog = ["C", "C", "A7", "A7", "D7", "G7", "C", "G7", "C", "A7"]
    tune = ["E5 .5 G5 1 C6 .5 A5 .5 G5 1 E5 .5", "D#5 .5 E5 1 G5 .5 E5 2", "E5 .5 G5 1 A5 .5 C#6 .5 A5 1 G5 .5", "E5 .5 F#5 .5 G5 .5 A5 .5 C#5 2", "D5 .5 F#5 1 A5 .5 C6 .5 A5 1 F#5 .5",
            "B5 .5 A5 1 G5 .5 F5 .5 D5 1 B4 .5", "C5 .5 E5 1 G5 .5 C6 2", "B5 .5 A5 .5 G5 .5 F5 .5 D5 1 G5 1", "E5 .5 G5 1 C6 .5 A5 .5 G5 1 E5 .5", "C#6 .5 A5 1 G5 .5 E5 2"]
    for i, c in enumerate(prog):
        t = i * 4; r, f, ch = C[c]
        for o, q in ((0, r), (2, f)): s.n("tuba", q, t + o, .7, 102); s.n("piano", m(q) + 12, t + o, .6, 92); s.n("drums", 36, t + o, .1, 84)
        for o in (1, 3):
            for q in ch.split(): s.n("piano", q, t + o, .4, 82); s.n("banjo", m(q) + 12, t + o, .3, 72)
            s.n("drums", 40, t + o, .1, 58); s.n("drums", 76, t + o + .5, .1, 66)
        at = t; it = tune[i].split()
        for q, d in zip(it[::2], it[1::2]):
            s.n("piano", q, at, float(d) * .8, 106); s.n("piano", m(q) + 12, at, float(d) * .8, 84); s.n("clar", q, at, float(d) * .85, 90); at += float(d)
    for at in (40, 41):
        for q in (("D4 F4 G4 B4" if at == 40 else "C4 E4 G4 C5").split()): s.n("piano", q, at, .4, 112); s.n("banjo", q, at, .4, 100)
        s.n("tuba", "G1" if at == 40 else "C2", at, .5, 112); s.n("drums", 40, at, .1, 100)
    end = 41 * b; x = norm(s.render(16)); fx = np.zeros_like(x)
    x[int((end + .5) * SR):] = 0
    for i, at in enumerate((14, 14.5, 15, 30, 30.5, 31)): put(fx, coin(i % 3 * 2), at * b, .3, (-.5, 0, .5)[i % 3])
    x, mk = speak(x, [("Welcome to my shoppe!", 1.0), ("Rum for sale!", 5.0), ("Swords for sale!", 7.0), ("No refunds!", end + .75, 1.14)], .2, .95)
    stop = list(mk.values())[-1][1]; put(fx, till(), stop + .08, .75)
    save("5 Shoppes", (room(x, .6, .1) + fx)[:int((stop + 1.3) * SR)], .3)

def pillage():
    """Pillages and greedies: a galloping fiddle tune, a coin for every greedy, and the question every jobber asks."""
    bpm = 184; b = 60 / bpm; s = Song(bpm)
    for t in (("fiddle", 40, 104, 80, 45), ("squeeze", 21, 92, 48, 40), ("banjo", 105, 92, 34, 25), ("bass", 32, 118, 64, 15), ("flute", 73, 78, 94, 50), ("drums", 0, 114, 64, 35)): s.track(*t)
    C = {"G": ("G1", "D2", "B3 D4 G4"), "C": ("C2", "G1", "C4 E4 G4"), "D": ("D2", "A1", "A3 D4 F#4"), "Em": ("E2", "B1", "B3 E4 G4")}
    prog = ["G", "C", "G", "D", "Em", "C", "D", "G"]
    tune = ["G5 B5 D6 B5 G5 A5 B5 G5", "C6 B5 A5 G5 E5 G5 A5 C6", "B5 D6 B5 G5 D5 G5 B5 A5", "F#5 A5 D6 A5 F#5 E5 D5 F#5", "E5 G5 B5 G5 E5 F#5 G5 B5", "C6 E6 C6 A5 G5 A5 G5 E5", "D5 F#5 A5 C6 B5 A5 G5 F#5", "G5 B5 A5 F#5 G5 - G5 -"]
    for i, c in enumerate(prog):
        t = i * 4; r, f, ch = C[c]
        for j, q in enumerate(tune[i].split()):
            if q != "-": s.n("fiddle", q, t + j / 2, .45, 108 if j % 2 == 0 else 90); s.n("squeeze", m(q) - 12, t + j / 2, .4, 84); i > 3 and s.n("flute", m(q) + 12, t + j / 2, .4, 88)
        for o in range(4):
            s.n("bass", (r, f)[o % 2], t + o, .5, 108); s.n("drums", 36, t + o, .1, 96)
            for q in ch.split(): s.n("banjo", m(q) + 12, t + o + .5, .3, 92, .005)
            s.n("drums", 38 if o % 2 else 54, t + o, .1, 88); s.n("drums", 54, t + o + .5, .1, 74)
            if i > 3 and o % 2: s.n("drums", 39, t + o, .1, 100)
    hits = [32, 35, 38]                                                          # one hit for each "Greedy!"
    for j, at in enumerate(hits):
        for q in ("G4 B4 D5 G5", "A4 C5 E5 A5", "B4 D5 F#5 B5")[j].split(): s.n("fiddle", q, at, .4, 114); s.n("squeeze", q, at, .4, 110); s.n("banjo", q, at, .4, 110)
        s.n("bass", ("G1", "A1", "B1")[j], at, .5, 116)
        for k in (36, 38, 49): s.n("drums", k, at, .1, 108)
    end = 41 * b; x = norm(s.render(18)); x[int((end + .2) * SR):] = 0; fx = np.zeros_like(x)
    for j, at in enumerate(hits):
        for z in range(3): put(fx, coin(j * 3 + z), at * b + z * .09, .34, (-.6, 0, .6)[z])
    x, mk = speak(x, [("Grapple that ship!", 1.3), ("Get them, mates!", 5.4)] + [("Greedy!", at * b + .16, 1.08 + .05 * j) for j, at in enumerate(hits)] + [("So, where is my cut?", end + .35)], .2, .95)
    stop = list(mk.values())[-1][1]; put(fx, coin(-7), stop + .15, .5)
    save("6 Pillage and greedies", (room(x, .8, .12) + fx)[:int((stop + 1.0) * SR)], .3)

def gunning():
    """Gunning: a proud navy march with the real order of loading, one big bang, and the thing everybody forgets."""
    bpm = 148; b = 60 / bpm; s = Song(bpm)
    for t in (("tpt", 56, 98, 80, 45), ("bone", 57, 96, 46, 45), ("tuba", 58, 114, 64, 25), ("picc", 72, 80, 96, 50), ("horn", 60, 84, 40, 50), ("drums", 0, 118, 64, 40)): s.track(*t)
    C = {"C": ("C2", "G1", "E4 G4 C5"), "F": ("F1", "C2", "F4 A4 C5"), "G": ("G1", "D2", "D4 G4 B4"), "Am": ("A1", "E2", "E4 A4 C5")}
    prog = ["C", "F", "C", "G", "Am", "F"]
    tune = ["G4 1 C5 .75 C5 .25 E5 1 G5 1", "A5 1.5 G5 .5 F5 1 A5 1", "G5 1 E5 .75 C5 .25 E5 2", "D5 .75 E5 .25 D5 1 B4 1 G4 1", "C5 1 E5 .75 E5 .25 A5 2", "F5 .75 G5 .25 A5 1 C6 2"]
    for i, c in enumerate(prog):
        t = i * 4; r, f, ch = C[c]
        for o in range(4):
            s.n("tuba", (r, f)[o % 2], t + o, .5, 106); s.n("drums", 36, t + o, .1, 94)
            for q in ch.split(): s.n("horn", q, t + o + .5, .3, 82)
        for o, v in ((0, 96), (.5, 56), (.75, 60), (1, 96), (1.5, 56), (1.75, 60), (2, 96), (2.5, 70), (3, 96), (3.25, 60), (3.5, 76), (3.75, 84)): s.n("drums", 38, t + o, .1, v, .003)
        at = t; it = tune[i].split()
        for q, d in zip(it[::2], it[1::2]):
            d = float(d); s.n("tpt", q, at, d * .85, 106); s.n("bone", m(q) - 12, at, d * .85, 98); s.n("picc", m(q) + 12, at, d * .85, 88); at += d
    s.n("drums", 49, 0, 1, 96)
    for j in range(12): s.n("drums", 38, 24 + j / 4, .1, 34 + 6 * j, .003)       # drum roll before the shot
    end = 27 * b; x = norm(s.render(16.5)); x[int(end * SR):] = 0; t = np.arange(len(x)) / SR
    fuse = sosfilt(butter(2, 4000, "high", fs=SR, output="sos"), rng.normal(size=int(3 * b * SR))) * .06; put(x, fuse, 24 * b, 1)
    x, mk = speak(x, [("Powder!", 4 * b + .02), ("Wadding!", 8 * b + .02), ("Cannonball!", 12 * b + .02), ("Fire!", end - .7, 1.05), ("Oops. I forgot the water.", end + 1.35, 1.14)], .2, .95)
    put(x, boom(1.8, 3.0, 40), end, 1.15); stop = list(mk.values())[-1][1]; fx = np.zeros_like(x)
    d = Song(120); d.track("tb", 57, 112, 64, 40)
    for j, q in enumerate(("E3", "Eb3", "D3")): d.n("tb", q, j * .5, .45 if j < 2 else 1.3, 100, 0)
    r = norm(d.render(2)).mean(1); put(fx, r, stop + .05, .6)
    save("7 Gunning", room(x + fx, 1.0, .13)[:int((stop + 1.75) * SR)], .3)

os.makedirs(OUT, exist_ok=True)
for f in (message, salsa, theme, kraken, shoppe, pillage, gunning):
    if len(sys.argv) < 3 or f.__name__ in sys.argv[2:]: WORDS.clear(); f()
