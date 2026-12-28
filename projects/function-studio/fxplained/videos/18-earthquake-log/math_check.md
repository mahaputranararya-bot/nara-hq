# Math check: 8/8 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| One step: waves 10 times bigger | 10 | 10 | multiply once by 10 | ✅ |
| Two steps (6 → 8): 100 times bigger | 100 | 100 | multiply twice by 10 | ✅ |
| Energy per step is about 32 | 32 | 31.622776601683803 | 10^1.5 = 31.62… (standard magnitude-energy rule: log E grows by 1.5 per step) (shown rounded, tolerance 0.5) | ✅ |
| Energy for two steps: 1,000 | 1000 | 1000.0000000000007 | 31.62 × 31.62 (shown rounded, tolerance 1e-06) | ✅ |
| log 10 = 1 | 1 | 1 | count how many times you can divide by 10 | ✅ |
| log 100 = 2 | 2 | 2 | count how many times you can divide by 10 | ✅ |
| log 1,000 = 3 | 3 | 3 | count how many times you can divide by 10 | ✅ |
| 32 × 32 ≈ 1,000 | 1000 | 1024 | 1,024, rounded (shown rounded, tolerance 30) | ✅ |
