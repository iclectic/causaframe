# Scene format

A scene project is JSON:

```json
{
  "format": "causaframe",
  "version": "1.0.0"
}
```

It holds the semantic graph, the pattern, the metaphor statement, nodes, grids, paths, packets, beats, motions, the camera track, the 2D readings, and the warnings. The player and the exporter both call `sample(doc, time)`.

Version `1.0.0` is the only version this engine reads.

## Limits

The validator rejects documents with more than 200 entities or nodes, more than 500 motions, or a duration over three minutes. Numbers must be finite. A chart must be orthographic, level, and carry a reading.

Do not put secrets or whole source files in `excerpt`. A locator and a short quote are enough.

## Round trip

`npm run cf -- compile note.md --out scene.causaframe.json` writes the project. The player’s Scene file button downloads the same shape. Loading that JSON plays it without compiling again, after validation.

Model files are not embedded. A `.glb` is not executed and is not uploaded. Describe its parts in a note if they belong in the explanation.
