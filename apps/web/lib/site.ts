/** Public addresses. Guides and agents need the full ones. */
export const SITE = "https://matka.arnabsamanta.in";
export const REPOSITORY = "https://github.com/learner-enthusiast/Matka";
/** Graphs of what the agents did. Only the website has this page. */
export const DASHBOARD_PATH = "/dashboard";
export const INSTALL = "npm install -g matka-cli";

/** What to give a coding agent, so that it sets everything up. */
export const SETUP_PROMPT = `Set up Matka on this machine, so that I can follow and answer my coding agents from anywhere.

1. Read ${SITE}/docs/install.md and ${SITE}/docs/setup.md first, and follow them.
2. Install it with \`${INSTALL}\`. Do not use sudo and do not change my Node version without asking.
3. Run \`matka-cli login\`, show me the link and the code, and wait until I have approved this machine.
4. Show me what \`matka-cli setup --dry-run\` would change. After I agree, run \`matka-cli setup\` and \`matka-cli --detach\`.
5. Run \`matka-cli doctor\`, tell me in plain words what works, and what I do next.

Do not share sessions or turn on remote answers. Only I can do that, in my own terminal.`;
