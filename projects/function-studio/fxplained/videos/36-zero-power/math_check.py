import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def power(b, n):  # start at 1, multiply n times (divide for negative n)
    v = F(1)
    for _ in range(abs(n)): v = v * b if n > 0 else v / b
    return v
for n, v in ((3, 125), (2, 25), (1, 5), (0, 1), (-1, F(1, 5)), (-2, F(1, 25))): c.eq(f"5^{n} = {v}", v, power(5, n), "start at 1 and multiply or divide step by step")
c.true("Each step down divides by 5", all(power(5, n) / power(5, n - 1) == 5 for n in range(4, -3, -1)), "7 steps tested")
c.true("b^0 = 1 for many bases", all(power(b, 1) / b == 1 for b in (2, 7, 1000000, -3, F(1, 2))), "b ÷ b = 1 for 5 bases")
x = sp.symbols("x")
c.true("2ˣ, 3ˣ, 5ˣ and 0.5ˣ all pass through (0, 1)", all(sp.limit(b**x, x, 0) == 1 for b in (2, 3, 5, sp.Rational(1, 2))), "limits by computer algebra")
c.eq("The cube has 125 blocks, the plate 25, the stick 5", (125, 25, 5), (sum(1 for a in range(5) for b in range(5) for d in range(5)), sum(1 for a in range(5) for b in range(5)), len(range(5))), "count blocks")
c.done()
