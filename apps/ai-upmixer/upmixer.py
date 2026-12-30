"""Chunked stem separation with crossfade overlap-add. Demucs if installed, else a band-split fallback."""
import numpy as np

def fallback(x, sr):  # x: (2, n) -> {stem: (2, n)}; stems sum back to x
    f = np.fft.rfftfreq(x.shape[1], 1 / sr)
    bass = np.fft.irfft(np.fft.rfft(x) * (f < 120), x.shape[1])
    mid = (x - bass).mean(0, keepdims=True).repeat(2, 0)
    return {"bass": bass, "vocals": mid, "other": x - bass - mid}

def demucs():
    import torch
    from demucs.apply import apply_model
    from demucs.pretrained import get_model
    m = get_model("htdemucs").eval()
    def run(x, sr):  # expects 44.1 kHz
        with torch.no_grad():
            y = apply_model(m, torch.from_numpy(x).float()[None])[0].numpy()
        return dict(zip(m.sources, y))
    return run

class Streamer:
    def __init__(self, separate=fallback, sr=44100, chunk=44100, overlap=4410):
        self.sep, self.sr, self.chunk, self.ov = separate, sr, chunk, overlap
        self.buf, self.tail = np.zeros((2, 0), np.float32), {}
    def push(self, x):
        """feed (2, n); yields stem dicts of (2, chunk - overlap)"""
        self.buf = np.concatenate([self.buf, x], 1)
        ramp = np.linspace(0, 1, self.ov)
        while self.buf.shape[1] >= self.chunk:
            out = {}
            for k, v in self.sep(self.buf[:, :self.chunk], self.sr).items():
                v = v.copy()
                if k in self.tail:
                    v[:, :self.ov] = v[:, :self.ov] * ramp + self.tail[k] * (1 - ramp)
                self.tail[k] = v[:, -self.ov:]
                out[k] = v[:, :-self.ov]
            self.buf = self.buf[:, self.chunk - self.ov:]
            yield out
