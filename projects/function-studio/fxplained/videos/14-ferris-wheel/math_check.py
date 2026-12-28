import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import cmath, math
c = Check(__file__)
def seat(t):  # turn the arm 10 + 0i step by step with complex numbers and read the height
    z, n = 10 + 0j, 8000; step = cmath.exp(2j * math.pi * t / 8 / n)
    for _ in range(n): z *= step
    return 12 + z.imag
for t, m, w in [(0, 12, "start (side)"), (2, 22, "top"), (4, 12, "other side"), (6, 2, "bottom"), (8, 12, "one full turn")]:
    c.eq(f"{w}: {m} m at {t} min", m, seat(t), "turn the arm in 8,000 small steps", tol=1e-6)
hs = [seat(i / 10) for i in range(81)]
c.eq("Amplitude 10", 10, (max(hs) - min(hs)) / 2, "half of highest minus lowest", tol=1e-6)
c.eq("Midline 12", 12, (max(hs) + min(hs)) / 2, "halfway between highest and lowest", tol=1e-6)
c.eq("45° per minute", 45, F(360, 8), "one full turn (360°) in 8 minutes")
c.true("It repeats every 8 minutes", all(abs(seat(t) - seat(t + 8)) < 1e-6 for t in (0.7, 3.1, 5.5)), "compare the heights 8 minutes apart")
c.done()
