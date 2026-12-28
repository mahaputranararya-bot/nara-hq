import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x")
R = [F(i, 7) for i in range(-40, 41)]
c.eq("x²: 4 at 2 and 4 at −2", (4, 4), (2 * 2, (-2) * (-2)), "multiply")
c.eq("x³: 8 at 2 and −8 at −2", (8, -8), (2 * 2 * 2, (-2) * (-2) * (-2)), "multiply")
c.true("x² and x⁴ are even", all((-t)**2 == t**2 and (-t)**4 == t**4 for t in R), "81 fractions tested")
c.true("x³ and x⁵ are odd", all((-t)**3 == -(t**3) and (-t)**5 == -(t**5) for t in R), "81 fractions tested")
f = x + 2
c.same("x + 2: the mirror gives −x + 2 (different)", 2 - x, f.subs(x, -x), "computer algebra")
c.same("x + 2: the spin gives x − 2 (different)", x - 2, -f.subs(x, -x), "computer algebra")
c.true("x + 2 is not even and not odd", f.subs(x, -1) != f.subs(x, 1) and f.subs(x, -1) != -f.subs(x, 1), "f(1) = 3, f(−1) = 1")
rot = {(-a, -a**3) for a in range(-5, 6)}; org = {(a, a**3) for a in range(-5, 6)}
c.true("Half a turn moves x³ onto itself", rot == org, "turn 11 points by 180°: (x, y) → (−x, −y)")
c.done()
