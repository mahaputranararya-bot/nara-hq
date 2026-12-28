import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def waves(steps):  # multiply by 10 for every step
    v = 1
    for _ in range(steps): v *= 10
    return v
c.eq("One step: waves 10 times bigger", 10, waves(1), "multiply once by 10")
c.eq("Two steps (6 → 8): 100 times bigger", 100, waves(2), "multiply twice by 10")
e = math.exp(1.5 * math.log(10))
c.eq("Energy per step is about 32", 32, e, "10^1.5 = 31.62… (standard magnitude-energy rule: log E grows by 1.5 per step)", tol=0.5)
c.eq("Energy for two steps: 1,000", 1000, e * e, "31.62 × 31.62", tol=1e-6)
def zeros(n):  # how many times can we divide by 10 until we reach 1?
    k = 0
    while n > 1: n //= 10; k += 1
    return k
for n in (10, 100, 1000): c.eq(f"log {n:,} = {zeros(n)}", round(math.log10(n)), zeros(n), "count how many times you can divide by 10")
c.eq("32 × 32 ≈ 1,000", 1000, 32 * 32, "1,024, rounded", tol=30)
c.done()
