# ak-react

Scans changed React and Next.js code with `react-doctor`.

For Vercel's performance rules, which this plugin used to copy, install the original:
[vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills).

## Skills

| Skill | Description |
|-------|-------------|
| `react-doctor` | Scans changed React code with `react-doctor`, judges the findings, fixes the real ones |

## Usage

```bash
# Install the plugin
/plugin install ak-react@ak-marketplace

# Use the skill
/ak-react:react-doctor
```
