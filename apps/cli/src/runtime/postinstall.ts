import { findTmux, obtainTmux, packagedTools } from "./tmux.ts";

/**
 * Runs after `npm install`. A usable tmux on this computer is left alone.
 * Otherwise Matka gets one of its own. Never makes the installation fail,
 * because the first `matka-cli run` tries again.
 */
if (process.env["MATKA_SKIP_TMUX"] !== "1")
  try {
    const found = await findTmux(process.env).catch(() => undefined);
    const tmux = found ?? (await obtainTmux(process.env, packagedTools));
    console.log(
      `Matka uses tmux ${tmux.version}${found ? ", which is already installed" : ""}: ${tmux.path}`,
    );
  } catch (error) {
    console.log(
      `${error instanceof Error ? error.message : "tmux is missing."} Everything but matka-cli run works without it.`,
    );
  }
