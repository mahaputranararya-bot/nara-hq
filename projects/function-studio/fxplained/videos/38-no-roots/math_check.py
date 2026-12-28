import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x"); xr = sp.symbols("x", real=True)
c.eq("1 → 2, 0 → 1, −1 → 2", (2, 1, 2), (1*1 + 1, 0*0 + 1, (-1)*(-1) + 1), "arithmetic")
c.eq("The smallest value of x² + 1 is 1", 1, min(F(i, 50)**2 + 1 for i in range(-500, 501)), "tried 1,001 values")
c.eq("x² + 1 = 0 has no real solution", [], sp.solve(xr**2 + 1, xr), "computer algebra with real x only")
c.eq("b² − 4ac = −4", -4, sp.discriminant(x**2 + 1, x), "computer algebra")
def roots(k): return len(sp.solveset(xr**2 + k, xr, sp.S.Reals))
c.eq("x² − 4, x², x² + 1.6 have 2, 1 and 0 roots", (2, 1, 0), (roots(-4), roots(0), roots(sp.Rational(8, 5))), "solve each equation")
def sign(b, d): return b*b - 4*d
ok = all((sign(b, d) > 0) + (sign(b, d) >= 0) == len(set(sp.real_roots(sp.Poly(x**2 + b*x + d, x)))) for b in range(-4, 5) for d in range(-3, 6))
c.true("Rule: positive 2, zero 1, negative 0", ok, "81 equations solved and counted")
c.done()
