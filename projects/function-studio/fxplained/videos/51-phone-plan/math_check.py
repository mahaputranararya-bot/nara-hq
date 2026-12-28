import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def bill(gb):  # second way: buy the gigabytes one by one, in rupiah
    total = 50000
    for i in range(1, gb + 1):
        if i > 10: total += 10000
    return total
c.eq("3, 7 and 10 GB: always Rp50,000", (50000,) * 3, (bill(3), bill(7), bill(10)), "count block by block")
c.eq("11, 12, 13, 14 GB: 60, 70, 80, 90 thousand", (60000, 70000, 80000, 90000), tuple(bill(g) for g in (11, 12, 13, 14)), "count block by block")
C = lambda x: 50 if x <= 10 else 50 + 10 * (x - 10)
c.true("The formula gives the same bill for 0 to 40 GB", all(C(g) * 1000 == bill(g) for g in range(41)), "41 values compared")
c.eq("Both rules meet at the corner (10, 50)", 50, 50 + 10 * (10 - 10), "put x = 10 in the second rule")
c.eq("14 GB: 50 + 4 · 10 = 90", 90, C(14), "formula")
c.done()
