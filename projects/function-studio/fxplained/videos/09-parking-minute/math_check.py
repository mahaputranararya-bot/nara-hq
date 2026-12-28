import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def pay(m):  # stand at the gate and pay again each time a new hour starts
    total, start = 0, 0
    while start < m: total += 3000; start += 60
    return total
for m, p in [(5, 3000), (60, 3000), (61, 6000), (120, 6000), (180, 9000), (240, 12000)]:
    c.eq(f"{m} minutes = Rp{p:,}", p, pay(m), "pay Rp3,000 each time a new hour starts")
c.eq("One second after 60 minutes the price is Rp6,000", 6000, pay(60 + F(1, 60)), "same method with 60 min 1 s")
c.true("Formula 3,000 × (hours rounded up) is the same for 0–240 minutes", all(3000 * sp.ceiling(F(m, 60)) == pay(m) for m in range(0, 241)), "compared for 241 values")
c.eq("The extra minute costs Rp3,000", 3000, pay(61) - pay(60), "subtract the two prices")
c.done()
