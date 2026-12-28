import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def grid(d, n=2000):  # count tiny squares inside a circle of diameter d
    r, s = d / 2, d / n
    return sum(2 * math.sqrt(max(0, r*r - (-r + (i + .5) * s) ** 2)) * s for i in range(n))
c.eq("20 cm pizza (r = 10) has about 314 cm²", 314, grid(20), "slice the circle into 2,000 thin strips and add them", tol=0.5)
c.eq("40 cm pizza (r = 20) has about 1,257 cm²", 1257, grid(40), "slice into 2,000 thin strips", tol=0.5)
c.eq("Big = 4 small", 4, grid(40) / grid(20), "divide the two strip areas", tol=0.001)
c.eq("Two small = half of the big one", 0.5, 2 * grid(20) / grid(40), "divide the strip areas", tol=0.001)
c.eq("3 times as wide = 9 times the area", 9, grid(45) / grid(15), "strip areas of a 45 cm and a 15 cm pizza", tol=0.001)
c.true("Both small pizzas fit inside", 20 + 20 <= 40, "side by side they are exactly as wide as the big one")
c.done()
