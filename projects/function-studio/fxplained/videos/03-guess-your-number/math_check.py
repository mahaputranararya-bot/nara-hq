import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def ask(secret, n):
    lo, hi, q = 1, n, 0
    while lo < hi:
        m = (lo + hi) // 2; q += 1
        if secret > m: lo = m + 1
        else: hi = m
    return q, lo
r = [ask(k, 1000) for k in range(1, 1001)]
c.true("10 questions always find a number from 1 to 1,000", max(q for q, _ in r) == 10 and all(r[k-1][1] == k for k in range(1, 1001)), "played the game with all 1,000 secret numbers")
w, L = 1000, [1000]
while w > 1: w = math.ceil(w / 2); L.append(w)
c.eq("Numbers left (at most)", [1000, 500, 250, 125, 63, 32, 16, 8, 4, 2, 1], L, "cut in half and round up, 10 times")
c.eq("2^10 = 1,024", 1024, 32 * 32, "2^5 = 32, and 32 × 32")
c.eq("log₂ 1,024 = 10", 10, len(bin(1024)) - 3, "count the zeros of 1,024 written in binary (10000000000)")
c.eq("log₂ 1,024 = 10", 10, math.log(1024) / math.log(2), "calculator: ln 1024 ÷ ln 2")
c.eq("1 million needs 20 questions", 20, math.ceil(math.log2(10**6)), "20 is the first power of 2 above a million: 2^20 = 1,048,576")
c.eq("1 billion needs 30 questions", 30, max(ask(k, 10**9)[0] for k in (1, 7, 10**9, 637, 123456789, 999999999)), "played the game with six numbers up to a billion")
c.true("The hidden number 637 is found", ask(637, 1000) == (10, 637), "played it")
c.done()
