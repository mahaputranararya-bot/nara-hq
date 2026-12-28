import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def ride(start, per_km, km):  # let the meter run kilometre by kilometre
    p = start
    for _ in range(km): p += per_km
    return p
B = lambda k: ride(10000, 2000, k); G = lambda k: ride(2000, 4000, k)
c.eq("2 km: Blue 14,000, Green 10,000", (14000, 10000), (B(2), G(2)), "meter, km by km")
c.eq("7 km: Blue 24,000, Green 30,000", (24000, 30000), (B(7), G(7)), "meter, km by km")
c.eq("Same price at 4 km", 4, next(k for k in range(50) if B(k) == G(k)), "search for the first km with equal prices")
x = sp.symbols("x"); c.eq("10 + 2x = 2 + 4x gives x = 4", 4, sp.solve(sp.Eq(10 + 2*x, 2 + 4*x), x)[0], "computer algebra")
c.eq("Price at 4 km is 18,000", (18000, 18000), (B(4), G(4)), "both meters")
c.true("Green is cheaper before 4 km, Blue after", all(G(k) < B(k) for k in range(4)) and all(B(k) < G(k) for k in range(5, 40)), "tested 0–39 km")
c.done()
