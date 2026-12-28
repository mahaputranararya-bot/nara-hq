# Math check: 9/9 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| start (side): 12 m at 0 min | 12 | 12.0 | turn the arm in 8,000 small steps (shown rounded, tolerance 1e-06) | ✅ |
| top: 22 m at 2 min | 22 | 22.000000000002196 | turn the arm in 8,000 small steps (shown rounded, tolerance 1e-06) | ✅ |
| other side: 12 m at 4 min | 12 | 12.00000000000002 | turn the arm in 8,000 small steps (shown rounded, tolerance 1e-06) | ✅ |
| bottom: 2 m at 6 min | 2 | 1.9999999999991243 | turn the arm in 8,000 small steps (shown rounded, tolerance 1e-06) | ✅ |
| one full turn: 12 m at 8 min | 12 | 12.000000000000018 | turn the arm in 8,000 small steps (shown rounded, tolerance 1e-06) | ✅ |
| Amplitude 10 | 10 | 10.000000000001535 | half of highest minus lowest (shown rounded, tolerance 1e-06) | ✅ |
| Midline 12 | 12 | 12.00000000000066 | halfway between highest and lowest (shown rounded, tolerance 1e-06) | ✅ |
| 45° per minute | 45 | 45 | one full turn (360°) in 8 minutes | ✅ |
| It repeats every 8 minutes | true | True | compare the heights 8 minutes apart | ✅ |
