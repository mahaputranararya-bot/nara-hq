import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x")
f = lambda t: 0 * t + 5; g = lambda t: t
c.eq("1, 100 and 1 000 000 all give 5", (5, 5, 5), tuple(sp.Integer(5).subs(x, v) for v in (1, 100, 10**6)), "substitute with computer algebra")
c.eq("The slope is 0", 0, F(f(9) - f(1), 9 - 1), "rise ÷ run between two points")
c.true("The slope is 0 everywhere", sp.diff(sp.Integer(5), x) == 0, "derivative of a constant")
pairs = {(v, f(v)) for v in range(-50, 51)}
c.true("It is a function: every input has exactly 1 output", all(len({b for a, b in pairs if a == v}) == 1 for v in range(-50, 51)), "count the arrows for 101 inputs")
c.eq("Identity: 3 → 3 and 8 → 8", (3, 8), (sp.sympify("x").subs("x", 3), sp.sympify("x").subs("x", 8)), "substitute")
c.true("Identity gives back every number", all(g(g(v)) == v for v in range(-100, 101)), "put it in twice, 201 numbers")
price = lambda plates: 100_000
c.eq("1 plate or 10 plates: the same price", 0, price(10) - price(1), "difference")
c.done()
