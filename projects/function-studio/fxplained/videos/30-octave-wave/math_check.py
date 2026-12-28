import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def ups(f, T=1.0, N=200000):  # count how often sin(2πft) goes from below to above zero
    n = 0; p = -1.0
    for i in range(N):
        v = math.sin(2 * math.pi * f * (i + 0.5) * T / N)
        if v > 0 and p <= 0: n += 1
        p = v
    return n
c.eq("The note A: 440 shakes in one second", 440, ups(440), "count the waves of sin(2π·440·t)")
c.eq("One octave up: 880", 880, ups(880), "count the waves of sin(2π·880·t)")
c.eq("440 × 2 = 880", 880, 440 + 440, "add")
c.eq("3 low waves and 6 high waves in the same time", (3, 6), (ups(440, 3 / 440), ups(880, 3 / 440)), "count in 3/440 of a second")
S = lambda k: next(p for p in range(1, 721) if all(abs(math.sin(math.radians(k * (x + p))) - math.sin(math.radians(k * x))) < 1e-9 for x in range(0, 360, 7)))
c.eq("sin x repeats every 360°", 360, S(1), "search for the smallest shift that changes nothing")
c.eq("sin 2x repeats every 180°", 180, S(2), "search for the smallest shift that changes nothing")
c.eq("3 sin x is 3 times taller, same 360° width", (3, 360), (round(max(3 * math.sin(math.radians(d)) for d in range(361)), 9), S(1)), "largest value on 0–360°")
c.done()
