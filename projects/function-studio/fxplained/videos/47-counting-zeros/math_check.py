import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def tens(n):  # divide by 10 until 1 is left
    k = 0
    while n > 1: n = F(n, 10); k += 1
    return k
c.eq("log of 100, 1,000, 10,000, 100,000, 1,000,000 = 2, 3, 4, 5, 6", [2, 3, 4, 5, 6], [tens(10**k) for k in (2, 3, 4, 5, 6)], "divide by 10 and count")
c.eq("Zeros in these numbers", [2, 3, 4, 5, 6], [str(10**k).count("0") for k in (2, 3, 4, 5, 6)], "count the digits 0")
c.eq("1,000 = 10 × 10 × 10", 1000, 10 * 10 * 10, "multiply")
lo, hi = 2.0, 3.0
for _ in range(60):
    m = (lo + hi) / 2
    if 10 ** m < 500: lo = m
    else: hi = m
c.eq("log 500 is about 2.7 (2.69897)", (2.7, 2.69897), (round(lo, 1), round(lo, 5)), "halve the gap 60 times until 10^m = 500")
c.true("500 is between 100 and 1,000", 100 < 500 < 1000 and 2 < lo < 3, "compare")
c.eq("10 times more is always +1", [1.0] * 4, [round(math.log2(10 * v) / math.log2(10) - math.log2(v) / math.log2(10), 9) for v in (1, 7, 500, 1e5)], "change of base with log2")
c.done()
