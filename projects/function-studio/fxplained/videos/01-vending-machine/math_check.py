import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x, y = sp.symbols("x y", real=True)
c.eq("f(3) = 7 for f(x) = 2x + 1", 7, sum([3, 3, 1]), "2 times 3 as repeated adding: 3 + 3 + 1")
c.eq("Undo it: 7 comes only from 3", {3}, set(sp.solve(2*x + 1 - 7, x)), "solve 2x + 1 = 7 backwards")
c.true("y = x² touches every vertical line once", all(len(sp.solve(y - q**2, y)) == 1 for q in range(-10, 11)), "solve for y at 21 different x values: always 1 answer")
c.eq("x = y² at x = 4 gives 2 and −2", {2, -2}, set(sp.roots(y**2 - 4, y)), "roots of y² − 4 = (y − 2)(y + 2)")
c.true("2² and (−2)² are both 4", 2*2 == 4 and (-2)*(-2) == 4, "multiply back")
c.done()
