import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x", real=True)
def turns(f, lo=-4, hi=4, n=8000):  # walk along the curve, count where it changes between up and down
    v = [f(lo + (hi - lo) * i / n) for i in range(n + 1)]; up = [b > a for a, b in zip(v, v[1:])]
    return [round(lo + (hi - lo) * (i + 1) / n, 2) for i in range(len(up) - 1) if up[i] != up[i + 1]]
c.eq("x³ − 3x turns at x = −1 and x = 1", [-1, 1], turns(lambda t: t**3 - 3*t), "walk along the curve in 8,000 steps")
c.eq("Heights there: 2 and −2", (2, -2), ((-1)**3 + 3, 1 - 3), "arithmetic")
c.eq("Derivative zero at the same places", [-1, 1], sorted(sp.solve(sp.diff(x**3 - 3*x, x), x)), "computer algebra")
c.eq("x³ + 3x has no turns", [], turns(lambda t: t**3 + 3*t), "walk along the curve")
R = range(-3, 4); s = {len(turns(lambda t: a*t**3 + b*t*t + d*t, -9, 9, 3600)) for a in (1, -1) for b in R for d in R}
c.eq("Cubics have only 0 or 2 turns", {0, 2}, s, "98 different cubics counted")
c.eq("The three small graphs have 1, 2 and 3 turns", (1, 2, 3), (len(turns(lambda t: 1.6*t*t - 1)), len(turns(lambda t: 2*(1.4*t**3 - 1.1*t))), len(turns(lambda t: 4.2*t**4 - 4.2*t*t + .3))), "walk along each curve")
c.done()
