# Module Skills

Agent skills in this module live under `skills/<skill-name>/`. Each follows
`AGENT_SKILLS_SPEC.md` and, when executable, `SKILL_CAPABILITY_PROTOCOL_SPEC.md`.

| Skill | Use when | Path |
|---|---|---|
| `cloud-file-search` | Use when the user asks to find files or folders in cloud storage by name, text, or a Drive space. | `cloud-file-search/SKILL.md` |
| `cloud-file-download` | Use when the user asks for a downloadable link for an existing cloud file after locating it in Drive. | `cloud-file-download/SKILL.md` |

Verify from the repository root:

```bash
node ../sdkwork-specs/tools/check-agent-skills.mjs --root .
```
