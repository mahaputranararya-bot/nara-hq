import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
v = [1000]
for _ in range(29): v.append(v[-1] + v[-1])  # double by adding, day by day
day = lambda d: v[d - 1]
c.eq("Days 1, 2, 3: 1,000, 2,000, 4,000", (1000, 2000, 4000), (day(1), day(2), day(3)), "double day by day")
c.eq("Day 11: about 1 million", 1.0, day(11) / 1e6, f"{day(11):,}", tol=0.03)
c.eq("Day 21: about 1 billion", 1.0, day(21) / 1e9, f"{day(21):,}", tol=0.06)
c.eq("Day 24: 8.4 billion", 8.4, day(24) / 1e9, f"{day(24):,}", tol=0.05)
c.eq("Day 24 is the first day above 8.3 billion people", 24, next(d for d in range(1, 31) if day(d) > 8.3e9), "search day by day; the world has about 8.2 to 8.3 billion people")
# logistic curve, second way: each day grows by the doubling rate times the free part (tiny time steps)
import math
n, L, dt = 1e-6, 8.2, 1e-3
S = lambda d: L / (1 + (L / 1e-6 - 1) * 2 ** (-(d - 1)))
ok = True
for i in range(33000):
    k = lambda y: math.log(2) * y * (1 - y / L)
    a = k(n); b = k(n + dt / 2 * a); n += dt * b
    if (i + 1) % 1000 == 0 and abs(n - S(1 + (i + 1) * dt)) > 0.01: ok = False
c.true("The S curve is a true logistic curve with the same start", ok, "simulated growth in 33,000 small steps")
c.true("The S curve stays below the limit", all(S(d) < L for d in range(1, 40)), "39 days tested")
c.done()
