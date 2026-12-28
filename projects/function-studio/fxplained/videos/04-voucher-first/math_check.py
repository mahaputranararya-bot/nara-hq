import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x")
c.eq("Voucher first: 100,000 − 10,000", 90000, 10000 * 9, "10,000 is one tenth, so nine tenths are left")
c.eq("Then 20% off: 72,000", 72000, 90000 - sum([90000 // 10] * 2), "take away 10% (9,000) two times")
c.eq("Discount first: 80,000", 80000, 100000 - sum([100000 // 10] * 2), "take away 10% (10,000) two times")
c.eq("Then the voucher: 70,000", 70000, 80000 - 10000, "count down 10,000")
f, g = F(4, 5) * x, x - 10000
c.eq("f(g(100,000)) with formulas", 72000, sp.expand(f.subs(x, g)).subs(x, 100000), "one formula: f(g(x)) = 0.8x − 8,000")
c.eq("g(f(100,000)) with formulas", 70000, sp.expand(g.subs(x, f)).subs(x, 100000), "one formula: g(f(x)) = 0.8x − 10,000")
c.eq("Difference = Rp2,000", 2000, sp.expand(f.subs(x, g) - g.subs(x, f)), "subtract the two formulas: always 2,000, for every price")
c.eq("20% of 100,000 and of 90,000", [20000, 18000], [100000 / 5, 90000 / 5], "20% is one fifth: divide by 5")
c.done()
