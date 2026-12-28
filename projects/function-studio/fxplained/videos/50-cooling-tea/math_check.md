# Math check: 7/7 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| Gap at 0, 15, 30, 45, 60 min: 64, 32, 16, 8, 4 | (64, 32, 16, 8, 4) | (64.0, 32.000000007894414, 16.00000000789426, 8.000000005920663, 4.000000003947091) | 60,000 small cooling steps (shown rounded, tolerance 0.01) | ✅ |
| First 5 minutes: 13 degrees lost | 13 | 13.203166332840425 | small cooling steps (shown rounded, tolerance 0.5) | ✅ |
| Last 5 minutes of the hour: 1 degree lost | 1 | 1.039684200191017 | small cooling steps (shown rounded, tolerance 0.1) | ✅ |
| Tea at 0, 5, 15, 30 min: 90, 77, 58, 42 | (90, 77, 58, 42) | (90.0, 76.79683366715958, 58.000000007894414, 42.00000000789426) | room 26 plus the gap (shown rounded, tolerance 0.5) | ✅ |
| 90 − 26 = 64 | 64 | 64 | subtract | ✅ |
| The tea never goes below the room | true | True | the gap stays above 0 | ✅ |
| Every 5 minutes lose less than the 5 before | true | True | 11 comparisons | ✅ |
