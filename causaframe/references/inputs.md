# Inputs

The engine accepts a combination by compiling each file and, when you need one story, by you writing a note that cites them. It does not merge conflicting claims on its own.

## Note grammar

```text
title: Checkout split and join
summary: One sentence the picture can support.
metaphor: Left to right is handling order, not a map.
pattern: pipeline
assumption: Inventory and payment may overlap.
source: notebook | Short locator and excerpt.

entity client "Client" kind=actor
entity api "API" kind=component

flow client -> edge -> api
parallel api -> inventory
parallel api -> payments
join inventory, payments -> ledger

Client flows to Edge.
```

Also recognised: `contains`, `depends on`, `calls`, `level=N`, `value=N`, `unit=cycles`.

`pattern` may be `pipeline`, `layered-hierarchy`, `spatial-network`, `spatial-chart`, `directed-flow`, `exploded-assembly`, `branching`, or `nested-systems`. Unknown lines are skipped and listed. They are not interpreted as instructions.

## Tables

CSV with a label column and a numeric column becomes `spatial-chart`. Values stay in the 2D reading.

## Source code

TypeScript or JavaScript is parsed as syntax. Functions become entities. Calls become `calls` edges with rule `syntactic-call`. The file is not run. Comments are not instructions. A call is not a cause and not a runtime trace.

## PDF, images, logs

This repository does not bundle a PDF text extractor. Extract text locally and pass the text. Do not upload the PDF.

An image or a GLB is a source you can look at. The engine will not fetch it and will not treat pixels as a mechanism. Write the entities you can actually see.

Event logs can be written as `flow` and `parallel` lines once you have decided which fields are entities. Do not invent a cause the log does not state.

## Built-in films

- `npm run cf -- cache --resident l3` — memory journey
- `causaframe/assets/examples/checkout.cf`
- `causaframe/assets/examples/latency.csv`
- `causaframe/assets/examples/quote.ts`
