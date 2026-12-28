# f(x)plained video pack

60 vertical YouTube Shorts (1080×1920, 30–60 s) that teach functions to Grade 10 students in simple English.

- **[QUEUE.md](QUEUE.md)** — all topics and what is finished
- **[DECISIONS.md](DECISIONS.md)** — choices made while building
- **videos/NN-name/** — one folder per video:

| File | What it is |
|---|---|
| `NN-name.mp4` | the finished video with captions and small sound effects, no voice |
| `script.md`, `voiceover.txt` | what to say, with times |
| `captions.srt` | captions for YouTube |
| `storyboard.md`, `storyboard.jpg` | scene by scene, with real frames |
| `youtube.md` | title, description, tags |
| `math_check.py`, `math_check.md` | every example solved again a second way |
| `review.md` | scores and what was fixed |
| `video.js` | the motion graphics code |

## Render a video again

```bash
cd engine && npm install && pip install sympy
```

```bash
node build.js ../videos/01-vending-machine
```

## Add a real voice

1. Record `voiceover.txt` line by line.
2. Put the length of each line in seconds in `video.js`: `voDur: [3.1, 4.0, …]`.
3. Render again. Pictures and captions now follow the voice.
4. Put the voice on top in CapCut, or: `ffmpeg -i video.mp4 -i voice.mp3 -filter_complex "[0:a]volume=0.5[a];[a][1:a]amix=inputs=2:duration=first:normalize=0" -c:v copy out.mp4`

## Check everything

```bash
node engine/finish.js --verify
```
