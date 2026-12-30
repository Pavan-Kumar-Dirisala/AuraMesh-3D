import numpy as np
from upmixer import Streamer
x = np.random.default_rng(0).uniform(-1, 1, (2, 20000)).astype(np.float32)
s = Streamer(chunk=4000, overlap=400)
y = np.concatenate([sum(o.values()) for i in range(0, 20000, 777) for o in s.push(x[:, i:i + 777])], 1)
assert y.shape[1] > 15000 and np.allclose(y, x[:, :y.shape[1]], atol=1e-4)
print("overlap-add ok")
