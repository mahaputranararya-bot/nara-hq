import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x, y = sp.symbols("x y")
P = {1: ((0, 1), (1, 3)), 2: ((0, 3), (1, 2)), 3: ((0, -2), (2, -1))}  # points read from the drawn graph
E = {1: 2*x + 1, 2: -x + 3, 3: sp.Rational(1, 2)*x - 2}
for n, (p, q) in P.items():
    line = sp.expand((y - p[1]) * (q[0] - p[0]) - (q[1] - p[1]) * (x - p[0]))
    c.same(f"Line {n} is y = {E[n]}", sp.solve(line, y)[0], E[n], "line through two points of the drawing")
c.eq("Crossings of the y axis: 1, 3, −2", (1, 3, -2), tuple(e.subs(x, 0) for e in E.values()), "put x = 0")
c.eq("Up or down for each step: +2, −1, +0.5", (2, -1, sp.Rational(1, 2)), tuple(sp.diff(e, x) for e in E.values()), "derivative")
c.true("You can get 0, 1 or 3 right, never exactly 2", {sum(a == b for a, b in zip(p, (0, 1, 2))) for p in __import__("itertools").permutations((0, 1, 2))} == {0, 1, 3}, "all 6 ways to match")
c.done()
