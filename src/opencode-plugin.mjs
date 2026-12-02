/**
 * OpenCode loads the default export of a local plugin directory as its entry
 * point. Veyra's adapter itself stays SDK-free so the same code can be driven
 * by tests without OpenCode installed.
 */

export { openCodePlugin as default, setupOpenCodePlugin } from './opencode-adapter.mjs'
