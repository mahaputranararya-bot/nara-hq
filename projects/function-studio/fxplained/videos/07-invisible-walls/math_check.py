import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x, y = sp.symbols("x y")
for a, b in [("2", 0.5), ("10", 0.1), ("0.5", 2), ("0.1", 10), ("0.01", 100)]:
    c.eq(f"1/{a} = {b}", b, sp.solve(sp.Rational(a) * y - 1, y)[0], f"which y makes {a} × y = 1?")
c.true("y = 1/x is never 0", sp.solve(sp.Eq(1/x, 0), x) == [], "solve 1/x = 0: no answer, because 1 = 0 × x is impossible")
c.true("x = 0 is not allowed", sp.limit(1/x, x, 0, "+") == sp.oo and sp.limit(1/x, x, 0, "-") == -sp.oo, "go close to 0 from both sides: the answers run away to +∞ and −∞")
c.eq("Far to the right it goes to 0", 0, sp.limit(1/x, x, sp.oo), "limit as x gets huge")
c.done()
