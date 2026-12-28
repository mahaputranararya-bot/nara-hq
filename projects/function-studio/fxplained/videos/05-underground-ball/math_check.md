# Math check: 6/6 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| At 2 s the ball is 20 m high | 20 | 20.000000000043503 | simulate the flight in 200,000 tiny steps (shown rounded, tolerance 0.001) | ✅ |
| At 4 s it lands | 0 | 7.974164530728453e-11 | simulate the flight (shown rounded, tolerance 0.001) | ✅ |
| At 5 s the equation says −25 m | -25 | -25.00000000005078 | simulate without a floor (shown rounded, tolerance 0.001) | ✅ |
| It is on the ground at t = 0 and t = 4 | [0, 4] | [0, 4] | factor: −5t(t − 4) | ✅ |
| 20 m is the highest point, at t = 2 | (2, 20) | (Fraction(2, 1), 20) | the top is halfway between the two ground times | ✅ |
| Height is never negative for 0 ≤ t ≤ 4 | true | True | tested 201 times between 0 and 4 | ✅ |
