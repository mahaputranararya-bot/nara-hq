import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x", real=True); f = lambda d: 8 * F(1, 2)**d
def eat(days):  # eat half every day
    p = F(8)
    for _ in range(days): p -= p / 2
    return p
c.eq("Days 0 to 5: 8, 4, 2, 1, 1/2, 1/4", [F(8), F(4), F(2), F(1), F(1, 2), F(1, 4)], [eat(d) for d in range(6)], "take away half, day by day")
c.eq("The rule 8 · (1/2)^x gives the same", [f(d) for d in range(6)], [eat(d) for d in range(6)], "formula against day-by-day eating")
c.eq("Day 8 is about 0.03", 0.03, float(eat(8)), "8 cut in half 8 times = 1/32", tol=0.002)
c.true("After 200 days it is still more than 0", eat(200) > 0, "exact fractions, no rounding")
g = 8 * sp.Rational(1, 2)**x
c.true("y = 0 has no solution", sp.solveset(g, x, sp.S.Reals) == sp.S.EmptySet, "solve 8 · (1/2)^x = 0")
c.eq("But the curve gets as close to 0 as you like", 0, sp.limit(g, x, sp.oo), "limit")
c.eq("Pizza in the hook: 1/64 after 6 cuts", F(1, 64), F(1, 2)**6, "1 cut in half 6 times")
c.done()
