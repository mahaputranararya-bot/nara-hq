import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def bounce(x, f, df):  # send a signal straight down at x, mirror it, return the height where it crosses x = 0
    m = df(x); L = math.hypot(m, 1); nx, ny = -m / L, 1 / L; d = -ny
    rx, ry = -2 * d * nx, -1 - 2 * d * ny
    return f(x) + ry * (-x / rx)
X = (-3.6, -2.6, -1.6, -0.8, 0.8, 1.6, 2.6, 3.6)
H = [bounce(x, lambda q: q * q / 8, lambda q: q / 4) for x in X]
c.true("All 8 signals meet at height 2 on y = x²/8", all(abs(h - 2) < 1e-9 for h in H), "mirror law, ray by ray")
c.eq("1 ÷ (4a) with a = 1/8 is 2", 2, 1 / (4 * F(1, 8)), "exact fractions")
for a in (F(1, 2), F(1), F(1, 20)): c.eq(f"Rule 1/(4a) also works for a = {a}", float(1 / (4 * a)), bounce(1.3, lambda q: float(a) * q * q, lambda q: 2 * float(a) * q), "mirror one signal", tol=1e-9)
D = [6 - x * x / 8 + math.hypot(x, 2 - x * x / 8) for x in X]
c.true("All signals travel the same distance (they arrive together)", max(D) - min(D) < 1e-9, f"path length {D[0]:.0f} for all 8")
C = [bounce(x, lambda q: 4 - math.sqrt(16 - q * q), lambda q: q / math.sqrt(16 - q * q)) for x in (0.8, 1.5, 2.2, 2.8, 3.3)]
c.true("The half circle has no single meeting point", max(C) - min(C) > 0.5, "heights " + ", ".join(f"{h:.2f}" for h in C))
c.done()
