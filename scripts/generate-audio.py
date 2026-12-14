"""Generate original procedural PCM contact and ambience samples."""
from pathlib import Path
import wave
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "public" / "assets" / "audio"
ROOT.mkdir(exist_ok=True, parents=True)
RATE = 24000
RNG = np.random.default_rng(5335)

def save(filename, samples):
    with wave.open(str(ROOT / (filename + ".wav")), "wb") as audio:
        audio.setparams((1, 2, RATE, len(samples), "NONE", "not compressed"))
        audio.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())

impacts = {
    "concrete": ([83, 151, 274], 14, .64),
    "brick": ([145, 276, 419], 21, .57),
    "wood": ([138, 193, 339], 20, .29),
    "metal": ([279, 459, 696, 1117], 6, .21),
    "glass": ([624, 1139, 2221, 3417, 5410], 12, .56),
    "stone": ([109, 206, 457], 18, .47),
    "ceramic": ([184, 715, 1729], 12, .36),
}
for name, (frequencies, decay, noisiness) in impacts.items():
    for variant in range(3):
        t = np.arange(int(RATE * .65)) / RATE
        wavelet = np.zeros_like(t)
        for index, freq in enumerate(frequencies):
            f = freq * RNG.uniform(.9, 1.10)
            wavelet += np.sin(t * f * np.pi * 2) * np.exp(-t * (decay + index * 2)) / (index + 1)
        noise = RNG.normal(0, .5, t.shape)
        if name in ("concrete", "wood", "brick"):
            noise = np.convolve(noise, np.ones(6) / 6, mode="same")
        if name in ("glass", "ceramic"):
            noise = noise - np.roll(noise, 1)
        wavelet += noise * noisiness * np.exp(-t * 18)
        if name == "glass":
            for _ in range(18):
                start = RNG.integers(200, 7200)
                pos = t[:700]
                wavelet[start:start+700] += np.sin(pos * RNG.uniform(1200, 7000) * np.pi * 2) * np.exp(-pos * 185) * .12
        save(f"{name}-{variant}", wavelet * np.minimum(1, t * 1500) * .55)

t = np.arange(RATE * 5) / RATE
for name, base in {"industrial": 47, "white": 59, "night": 40, "outdoor": 0}.items():
    bins = np.fft.rfftfreq(t.size, 1/RATE)
    noise = np.fft.irfft((RNG.normal(size=bins.size) + 1j * RNG.normal(size=bins.size)) / (1 + (bins / (115 if base else 60)) ** 1.5), n=t.size)
    noise *= (.07 if base else .16) / (np.std(noise) * 4)
    hum = np.sin(t * 2 * np.pi * base) * .025 + np.sin(t * 4 * np.pi * base) * .012
    save(name, noise + hum)
t = np.arange(int(RATE*.09))/RATE
save("click", np.sin(t*2*np.pi*360) * np.exp(-t*75) * np.minimum(t*2000,1)*.18)

t = np.arange(int(RATE*.34))/RATE
envelope = np.sin(np.pi * t / .34) ** 2
noise = RNG.normal(0, .12, t.shape)
save("scrape", (noise-np.roll(noise,2)+.12*np.sin(t*2*np.pi*(580+t*900))) * envelope)
save("roll", (np.convolve(noise,np.ones(10)/10,mode="same")+.22*np.sin(t*2*np.pi*(81+t*78))) * envelope)
