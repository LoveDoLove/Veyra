---
description: Open the Veyra Network Graph in your browser
argument-hint: [project path]
allowed-tools:
  - Bash(node:*)
  - Bash(cd:*)
---

Open the Veyra Network Graph and report its URL.

The optional project path argument is: $ARGUMENTS

Run exactly one Bash call with the bundled helper. Do not start a server,
curl the URL, or choose a port yourself.

- Argument empty: `node "${CLAUDE_PLUGIN_ROOT}/scripts/open-graph.mjs"`
- Argument non-empty: `cd <the argument above> && node "${CLAUDE_PLUGIN_ROOT}/scripts/open-graph.mjs"`

The helper starts the standalone Network Graph server when needed and prints one
line containing the graph URL. Reply with that URL.
