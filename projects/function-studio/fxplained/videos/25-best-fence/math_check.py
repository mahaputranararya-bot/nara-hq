import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__); x = sp.symbols("x")
for w, a in [(1, 9), (2, 16), (3, 21), (5, 25)]:
    c.eq(f"{w} × {10 - w} = {a} m²", a, sum(1 for i in range(w) for j in range(10 - w)), "count the square metres one by one")
    c.true(f"{w} × {10 - w} uses 20 m of fence", w + (10 - w) + w + (10 - w) == 20, "walk around it")
A = x * (10 - x)
c.eq("Roots 0 and 10", {0, 10}, set(sp.solve(A, x)), "solve area = 0")
c.eq("Best width is 5", 5, max(range(0, 1001), key=lambda i: (i / 100) * (10 - i / 100)) / 100, "tried 1,001 widths from 0 to 10")
c.same("Area can never be more than 25", 25 - A, (x - 5)**2, "25 − area is a square, so never negative")
r = 20 / (2 * math.pi); c.eq("A circle gives about 31.8 m²", 31.8, 20 * r / 2, "r = 20 ÷ 2π, area = ½ · circumference · r", tol=0.05)
c.done()
