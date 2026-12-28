import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def years(rate):  # second way: grow the money in tiny steps of 1/1000 year until it doubles
    step = (1 + rate / 100) ** (1 / 1000); m = 1.0; n = 0
    while m < 2: m *= step; n += 1
    return n / 1000
c.eq("72 ÷ 6, 8, 12, 24 = 12, 9, 6, 3", (12, 9, 6, 3), tuple(F(72, r) for r in (6, 8, 12, 24)), "fractions")
c.eq("Real doubling times are close: 6%, 8%, 12%", (12, 9, 6), (years(6), years(8), years(12)), "grow the money step by step", tol=0.15)
c.eq("24%: about 3 years", 3, years(24), "grow the money step by step (3.2 years)", tol=0.25)
m = F(1)
for _ in range(12): m += m * F(6, 100)
c.eq("1 million at 6% for 12 years: 2.01 million", 2.01, m, "add 6% twelve times", tol=0.005)
c.eq("log 2 ÷ log 1.06 ≈ 11.9", 11.9, years(6), "grow the money step by step", tol=0.05)
c.eq("72 can be divided by 2, 3, 4, 6, 8, 9, 12", [2, 3, 4, 6, 8, 9, 12], [d for d in range(2, 13) if 72 % d == 0], "test all numbers from 2 to 12")
c.true("The two curves are close (4% to 20%)", all(abs(72 / r - math.log(2) / math.log(1 + r/100)) < 0.45 for r in range(4, 21)), "17 rates compared, difference below half a year")
c.done()
