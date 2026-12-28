import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); t = sp.symbols("t")
h = -5*t**2 + 20*t
def fly(T, n=200000):  # second way: small time steps, start speed 20 m/s, gravity 10 m/s²
    y, v, d = 0.0, 20.0, T / n
    for _ in range(n): y += v * d - 5 * d * d; v -= 10 * d
    return y
c.eq("At 2 s the ball is 20 m high", 20, fly(2), "simulate the flight in 200,000 tiny steps", tol=0.001)
c.eq("At 4 s it lands", 0, fly(4), "simulate the flight", tol=0.001)
c.eq("At 5 s the equation says −25 m", -25, fly(5), "simulate without a floor", tol=0.001)
c.eq("It is on the ground at t = 0 and t = 4", {0, 4}, set(sp.solve(sp.factor(h), t)), "factor: −5t(t − 4)")
c.eq("20 m is the highest point, at t = 2", (2, 20), (F(0 + 4, 2), h.subs(t, 2)), "the top is halfway between the two ground times")
c.true("Height is never negative for 0 ≤ t ≤ 4", all(h.subs(t, F(i, 50)) >= 0 for i in range(201)), "tested 201 times between 0 and 4")
c.done()
