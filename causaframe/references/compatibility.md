# Compatibility

Research and checks below are dated 9 December 2026.

## What was checked in this repository

- `SKILL.md` matches the Agent Skills layout: directory name `causaframe`, YAML frontmatter, `name` and `description` within the published limits. Spec: https://agentskills.io/specification
- `npm test` runs the engine tests: cache accounting, evidence, determinism, chart camera, untrusted lines, syntax-only code.
- The player compiles and renders with WebGL in headless Chrome via SwiftShader. `npm run render:film` encodes an MP4 with the system ffmpeg. That is an actual local render, not a claim about another vendor’s agent.

## What follows from documentation, and was not executed here

These hosts were not installed in this session. Do not read the list as a test log.

| Host | Where a skill is discovered | Invocation, from that host’s docs |
| --- | --- | --- |
| OpenAI Codex | `.agents/skills/<name>/SKILL.md`, also `~/.agents/skills`. Codex’s own creator writes `~/.codex/skills`, which other agents do not read. | `$causaframe` or `/skills`. Docs: https://learn.chatgpt.com/docs/build-skills.md |
| Cursor | `.agents/skills`, `.cursor/skills`, and the user folders `~/.agents/skills` and `~/.cursor/skills`. Cursor also reads `.claude/skills` and `.codex/skills`. | `/causaframe` or the agent matching the description. Docs: https://cursor.com/docs/context/skills |
| Claude Code | `.claude/skills/<name>` and `~/.claude/skills/<name>`. | The skill name, or automatic use when the description matches. |
| xAI Grok Build | Agent Skills layout. This session is Grok Build, and it implemented the skill. It did not install the skill into a second Grok session. | Ask for a spatial explanation. The description is the trigger. |

This repo also links the skill at `.agents/skills/causaframe` and `.cursor/skills/causaframe` so a checkout is visible to Codex and Cursor without a copy.

Install for a single user, from a clone:

```bash
mkdir -p ~/.agents/skills
ln -s "$PWD/causaframe" ~/.agents/skills/causaframe
```

Restart the host if the new skill does not appear. Codex documents that behaviour.

## What this skill does not require

No OpenAI, Anthropic, xAI, or other model API key. No Remotion license. No Blender. No Unreal. Playback is a browser. The canonical MP4 path is Chrome plus ffmpeg on the machine that already has the scene.
