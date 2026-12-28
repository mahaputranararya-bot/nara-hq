# Math check: 7/7 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| 5 m takes about 1 s | 1.0 | 0.9999999999980838 | simulate the fall step by step (shown rounded, tolerance 0.005) | ✅ |
| 10 m takes about 1.4 s | 1.4 | 1.4142100000007973 | simulate the fall step by step (shown rounded, tolerance 0.02) | ✅ |
| 20 m takes 2 s | 2.0 | 2.000000000004635 | simulate the fall step by step (shown rounded, tolerance 0.005) | ✅ |
| The last 5 m of 10 m take 0.4 s | 0.4 | 0.4142100000027136 | difference of two simulations (shown rounded, tolerance 0.02) | ✅ |
| Double height = × 1.4 time | 1.4 | 1.4142100000035074 | ratio of two simulations (shown rounded, tolerance 0.02) | ✅ |
| With exact gravity 9.8: still 1.0, 1.4 and 2.0 | true | True | simulation with g = 9.8 | ✅ |
| Photo heights: after 0.2, 0.4 … 1.4 s | [0.2, 0.8, 1.8, 3.2, 5.0, 7.2, 9.8] | [0.2, 0.8, 1.8, 3.2, 5.0, 7.2, 9.8] | add up speed × time in 1 ms steps | ✅ |
