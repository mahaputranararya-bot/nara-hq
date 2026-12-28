import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def cubes(x):  # fill the folded box with 1 cm cubes, one by one
    side = [i for i in range(12)][x:12 - x]  # rows of the sheet that stay in the floor
    return sum(1 for a in side for b in side for h in range(x))
for x, v, d in ((1, 100, "10 × 10 × 1"), (2, 128, "8 × 8 × 2"), (5, 20, "2 × 2 × 5")): c.eq(f"Cut {x} cm: {d} holds {v}", v, cubes(x), "fill with 1 cm cubes and count")
c.eq("Cut 3 and 4 give less than 128", (108, 64), (cubes(3), cubes(4)), "fill and count")
X = sp.symbols("x"); V = sp.expand(X * (12 - 2*X)**2)
c.same("V = x(12 − 2x)² is a cubic: 4x³ − 48x² + 144x", V, 4*X**3 - 48*X**2 + 144*X, "computer algebra")
c.eq("Best cut is x = 2, also between whole numbers", 2, max((F(i, 100) for i in range(0, 601)), key=lambda q: q * (12 - 2*q)**2), "tried 601 cuts from 0 to 6 cm")
c.done()
