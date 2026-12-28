import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x", real=True); h = -x**2 + 8*x
c.eq("Roots are 0 and 8", {0, 8}, {(-8 + 8) / -2, (-8 - 8) / -2}, "quadratic formula with a = −1, b = 8, c = 0")
c.same("−x² + 8x = x(8 − x)", h, x * (8 - x), "multiply out")
c.eq("Put 0 and 8 back in", (0, 0), (-0 * 0 + 8 * 0, -8 * 8 + 8 * 8), "arithmetic: −64 + 64 = 0")
c.eq("Halfway between the roots is 4", 4, F(0 + 8, 2), "average of the roots")
c.eq("Height at 4 is 16", 16, max(-(i / 100)**2 + 8 * i / 100 for i in range(801)), "try 801 distances and take the highest")
c.eq("The top is at x = 4", 4, sp.solve(sp.diff(h, x), x)[0], "slope is zero there")
c.true("It lands at 8, not at 6 or 10", h.subs(x, 6) > 0 and h.subs(x, 10) < 0, "height at 6 is 12 (still flying); at 10 it is below the ground")
c.done()
