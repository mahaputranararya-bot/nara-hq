import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def drop(h, g=10.0, dt=1e-5):  # let the ball fall in tiny time steps, no formula
    v = y = t = 0.0
    while y < h: v += g * dt; y += v * dt; t += dt
    return t
t5, t10, t20 = drop(5), drop(10), drop(20)
c.eq("5 m takes about 1 s", 1.0, t5, "simulate the fall step by step", tol=0.005)
c.eq("10 m takes about 1.4 s", 1.4, t10, "simulate the fall step by step", tol=0.02)
c.eq("20 m takes 2 s", 2.0, t20, "simulate the fall step by step", tol=0.005)
c.eq("The last 5 m of 10 m take 0.4 s", 0.4, t10 - t5, "difference of two simulations", tol=0.02)
c.eq("Double height = × 1.4 time", 1.4, t10 / t5, "ratio of two simulations", tol=0.02)
c.true("With exact gravity 9.8: still 1.0, 1.4 and 2.0", [round(drop(h, 9.8), 1) for h in (5, 10, 20)] == [1.0, 1.4, 2.0], "simulation with g = 9.8")
c.eq("Photo heights: after 0.2, 0.4 … 1.4 s", [0.2, 0.8, 1.8, 3.2, 5.0, 7.2, 9.8], [round(sum(10 * (k + 0.5) * 0.001 * 0.001 for k in range(int(round(t * 1000)))), 2) for t in (0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4)], "add up speed × time in 1 ms steps")
c.done()
