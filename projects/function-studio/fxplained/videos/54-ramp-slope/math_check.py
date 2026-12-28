import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
c.eq("Slope of this ramp: 0.25", 0.25, math.tan(math.atan2(1, 4)), "tangent of its angle", tol=1e-12)
c.eq("Rule 1 : 12 is about 0.08", 0.08, F(1, 12), "fraction", tol=0.005)
c.eq("3 times too steep", 3, F(1, 4) / F(1, 12), "divide the fractions")
c.eq("1 m up needs 12 m across", 12, F(1) / F(1, 12), "rise ÷ slope")
c.eq("3 ramps of 4 m: each 1/3 m up, together 1 m up and 12 m across", (F(1, 12), 1, 12), (F(1, 3) / 4, 3 * F(1, 3), 3 * 4), "add the parts")
c.true("1/4 breaks the rule, 1/12 keeps it", F(1, 4) > F(1, 12) and F(1, 3) / 4 <= F(1, 12), "compare fractions")
c.done()
