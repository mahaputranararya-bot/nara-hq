import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x, d = sp.symbols("x d"); f = lambda v: v*v - 6*v + 5
g = lambda v: (v - 1) * (v - 5)  # second way: factored form
c.eq("Heights: 1 and 5 → 0, 2 and 4 → −3", (0, 0, -3, -3), (g(1), g(5), g(2), g(4)), "factored form (x − 1)(x − 5)")
c.same("Same height at 3 − d and 3 + d for every d", g(3 - d), g(3 + d), "computer algebra")
c.eq("Vertex (3, −4)", (3, -4), min(((F(i, 20), g(F(i, 20))) for i in range(-40, 180)), key=lambda p: p[1]), "lowest of 220 points")
c.eq("Halfway between the roots: 3", 3, F(1 + 5, 2), "roots by factoring")
c.eq("−b ÷ 2a = 3", 3, F(6, 2 * 1), "a = 1, b = −6")
c.eq("The roots are 1 and 5", [1, 5], [v for v in range(-50, 51) if f(v) == 0], "test 101 whole numbers")
c.done()
