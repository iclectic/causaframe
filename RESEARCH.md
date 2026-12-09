# Research notes

Checked on 9 December 2026. This file records what was opened and what was only named. It is not a claim that CausaFrame is the only project of its kind, and it is not a worldwide name search.

## Agent Skills

The skill follows the Agent Skills specification at https://agentskills.io/specification (fetched the same day): a directory whose name is the skill name, `SKILL.md` with YAML frontmatter, `name` matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, a description of at most 1024 characters, and optional `license`, `compatibility`, and `metadata`. Reference files are one level down and loaded when the task needs them.

A search of https://skills.sh on the same day did not return a skill named CausaFrame. Nearby names that did appear were CueFrame and Decaframe. Those are different projects.

## Where hosts look for skills

Read from each product’s documentation, not from a second install of that host:

- OpenAI Codex documents project skills in `.agents/skills/<name>/SKILL.md` and user skills in `~/.agents/skills`. Its own `$skill-creator` writes `~/.codex/skills`, which other agents do not read. Invocation is `$causaframe` or `/skills`. Source: https://learn.chatgpt.com/docs/build-skills.md
- Cursor documents `.agents/skills`, `.cursor/skills`, `~/.agents/skills`, and `~/.cursor/skills`, and also reads `.claude/skills` and `.codex/skills`. Source: https://cursor.com/docs/context/skills
- Claude Code documents `.claude/skills/<name>` and `~/.claude/skills/<name>`.
- This session is Grok Build. It wrote the skill. It did not install the skill into a separate Grok session and then invoke it.

This repository links the skill into `.agents/skills/causaframe` and `.cursor/skills/causaframe`. The engine tests and the local MP4 render were actually run here. Host discovery beyond this checkout was not.

## Nearby explanation tools

Looked up by name and public pages, not by reading every file:

| Project | What the public page said | License noted |
| --- | --- | --- |
| explain3d | Three.js explanations generated from a description | MIT |
| safis | Structured figures and explanations | MIT |
| visual-explanation-engine | Earlier compiler direction; the repository had moved on | — |
| explainframe | Explanation frames | — |
| teachable-figures | Figures aimed at teaching | — |
| CueFrame | Hosted service; the skill asks their API to render | Apache-2.0 |

CausaFrame keeps the scene on the machine that has the source. It does not call CueFrame or any other hosted renderer.

## Named in the brief, not file-reviewed

These were named as context and were not cloned or read file by file: Visualize, unrealmotion, motion-pack, visual-explainer, frontend-slides, hyperframes, flutter-state-visualiser, Manim, Remotion, Motion Canvas, Blender, and Three.js beyond its public license and the renderer API this project imports.

Three.js 0.170 is the renderer and is MIT. Remotion is not used, because its license is not plain MIT. Blender is not used, because it is GPL. The player does not shell out to either.

## What “checked” means here

`npm test` covers the cache model, evidence classes, determinism, the chart camera, untrusted lines, and syntax-only code. Headless Chrome with SwiftShader was used to look at the player. `npm run render:film` writes `films/processor-memory-journey.mp4` with ffmpeg on this machine. That is the extent of the runtime evidence.
