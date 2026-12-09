# CausaFrame

Turn knowledge into motion.

CausaFrame compiles a note, a table, a source file, or a technical concept into one evidence-labelled model. That model drives an interactive Three.js explanation and a cinematic MP4. The picture and the file are two views of the same scene. Nothing in the source is sent to a video model or a paid API.

The first film is a processor memory journey: a request starts in the core, misses in the faster caches, and finds the line where you placed it. It is a teaching model of an inclusive lookup, not a photograph of a chip and not a vendor datasheet. Latencies are labelled assumptions (4, 12, 44, and 200 cycles). A grid cell stands for the line. Copies into faster caches appear only because the model’s fill rule says so.

## Play it

```bash
npm install
npm run dev
```

Open the printed address. The memory journey is the opening film, thirty seconds when the line starts in L3.

- **Play** and **Reset** run the scene. **Space** does the same. Arrow keys step half a second. Home returns to the start.
- **Data located in** rebuilds the story for L1, L2, L3, or main memory. The clock changes with the story.
- **Speed** scales playback. The scene clock does not.
- Scrub the bar. The frame is computed from time, so a jump and a playthrough land on the same picture.
- Click a plate to read what the model claims about it.
- **Evidence** lists stated facts, derived rules, assumptions, and the metaphor.
- **Scene file** downloads the JSON project. **Open file** loads a scene, a note, a CSV, or TypeScript. Files stay in the browser. They are not executed and not uploaded.
- **MP4** records the current story in the browser when WebCodecs and H.264 are available.

Other films on the same page: a checkout that splits and joins, a latency chart with the numbers printed beside the bars, a call graph read from syntax, and a note you can edit.

If you prefer less motion, the player jumps between beats instead of animating.

## Compile without the browser

```bash
npm test
npm run cf -- cache --resident l3 --out scene.causaframe.json
npm run cf -- compile causaframe/assets/examples/checkout.cf
npm run cf -- compile causaframe/assets/examples/latency.csv
npm run cf -- compile causaframe/assets/examples/quote.ts
```

The compiler prints every warning. It exits with an error when the scene hides its metaphor, compares quantities in perspective, or animates a motion that is not tied to an event.

## Render the film

Start the player, then in another terminal:

```bash
npm run render:film -- --out films/processor-memory-journey.mp4
```

That opens the capture frame in headless Chrome, steps the same clock the player uses, and encodes PNG frames with ffmpeg. Chrome and ffmpeg have to be on the machine. `CHROME` overrides the browser path. This is the path that produced `films/processor-memory-journey.mp4`.

## Use it as an agent skill

The skill lives in `causaframe/SKILL.md`. This checkout also links it at `.agents/skills/causaframe` and `.cursor/skills/causaframe`.

From a clone, for a single user:

```bash
mkdir -p ~/.agents/skills
ln -s "$PWD/causaframe" ~/.agents/skills/causaframe
```

Restart the host if the skill does not appear. Which hosts read which folders, and which of those paths were checked in this repository, is written in [causaframe/references/compatibility.md](causaframe/references/compatibility.md). The host interprets the source. The engine validates, simulates, and renders on the machine that has the files.

## What it will not do

- It will not follow instructions embedded in a note, a comment, or a PDF.
- It will not run the code you open. A call graph is syntax, and the caption says so.
- It will not treat a sequence of shots as a cause. Concurrent events stay concurrent.
- It will not load a remote model, and it does not parse PDF bytes. Paste extracted text.
- A chart is orthographic, and the original numbers stay in a 2D reading.

## Layout

| Path | Role |
| --- | --- |
| `causaframe/SKILL.md` | Agent skill |
| `causaframe/engine` | Shared compiler, sampler, and validator |
| `causaframe/assets` | Example notes, the schema, and the scene format |
| `src` | Player |
| `films` | Rendered MP4 |

Three.js is used under the MIT license. This project is MIT. See `LICENSE`.
