# Screenshots for the main README

The root README references three images that do not exist yet. Until they do,
GitHub shows broken-image icons — so either add them or delete those lines.

Capture them with a real tour on screen (`npm run dev`, with both keys set),
in a browser window about **1440×900**, on a light desktop background.

| File | What to shoot | Why it matters |
| --- | --- | --- |
| `tour.png` | The tour page on a well-known repo — repo title, orientation, and the coverflow strip visible in one frame | The banner image. Most people decide whether to keep reading from this alone. |
| `landing.png` | The landing page, with the 3D commit deck in frame | Shows the entry point and the visual identity |
| `milestone.png` | One milestone: number, title, signal chips, and the lesson panel | Shows the actual output — the thing the project claims to produce |

A short GIF or MP4 of scrolling the timeline is worth more than all three
stills. If you record one, put it first and keep it under ~10 seconds and
~5 MB. GitHub renders GIFs inline in a README; MP4 needs to be dragged into a
release or issue and linked.

Two things worth having on screen when you shoot:

- A repository the viewer recognises — React, Flask, Express — so the output
  is checkable rather than abstract.
- A tour built **with** an `ANTHROPIC_API_KEY`. Without one the lessons are
  mechanical line counts, and the page says so in an orange banner, which is
  not what you want as a first impression.
