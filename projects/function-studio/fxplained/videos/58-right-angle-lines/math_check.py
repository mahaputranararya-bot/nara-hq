import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
def turn(m):  # second way: turn the direction (1, m) by 90 degrees with a rotation matrix
    v = sp.Matrix([[0, -1], [1, 0]]) * sp.Matrix([1, m]); return sp.Rational(v[1], 1) / v[0]
c.eq("Slope 2 turned by 90° is −1/2", F(-1, 2), F(str(turn(sp.Integer(2)))), "rotation matrix")
c.eq("The triangle corner (1, 2) moves to (−2, 1)", (-2, 1), tuple(sp.Matrix([[0, -1], [1, 0]]) * sp.Matrix([1, 2])), "rotation matrix")
c.eq("2 × (−1/2) = −1", -1, 2 * F(-1, 2), "fractions")
c.eq("Recipe: 3 → −1/3, −4 → 1/4, 2/5 → −5/2", (F(-1, 3), F(1, 4), F(-5, 2)), tuple(F(str(turn(m))) for m in (sp.Integer(3), sp.Integer(-4), sp.Rational(2, 5))), "rotation matrix")
c.eq("Angle between slopes 2 and −1/2 is 90°", 90, math.degrees(math.atan2(1, -2) - math.atan2(2, 1)), "angles with atan2", tol=1e-9)
c.eq("First scene: slopes 0.5 and −2 at the end, −0.22 at the start (130°)", (-1, -0.22), (0.5 * math.tan(math.atan(.5) + math.pi/2), 0.5 * math.tan(math.atan(.5) + math.radians(130))), "tangent of the angles", tol=0.005)
m, n = sp.symbols("m n", real=True)
c.same("90° exactly when m · n = −1", sp.Matrix([1, m]).dot(sp.Matrix([1, n])), 1 + m*n, "the dot product is 1 + mn, and it is 0 only for mn = −1")
c.true("Flat ⟂ vertical", sp.Matrix([1, 0]).dot(sp.Matrix([0, 1])) == 0, "dot product")
c.done()
