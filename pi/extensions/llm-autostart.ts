// Start the local llama.cpp router (~/bin/llm) when pi starts, if it isn't running yet.
// The router is left running after pi exits so several pi sessions can share it; idle models
// sleep after the timeout in ~/.config/llama/models.ini, so an idle router costs little memory.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ROUTER_URL = process.env.LLAMA_BASE_URL ?? "http://127.0.0.1:9931";
const LAUNCHER = existsSync(join(homedir(), "bin", "llm")) ? join(homedir(), "bin", "llm") : "llm";
const LOG_DIR = join(homedir(), ".cache", "llm");

async function healthy(): Promise<boolean> {
  try {
    const res = await fetch(`${ROUTER_URL}/health`, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

function startRouter(): void {
  mkdirSync(LOG_DIR, { recursive: true });
  const log = openSync(join(LOG_DIR, "router.log"), "a");
  // detached + own session: the router survives pi exiting and isn't killed by pi's Ctrl+C.
  const child = spawn(LAUNCHER, [], { detached: true, stdio: ["ignore", log, log] });
  child.on("error", () => {}); // e.g. launcher missing: the health check below reports it
  child.unref();
}

export default function (pi: ExtensionAPI) {
  pi.on("session_start", async (event, ctx) => {
    const refreshModels = () =>
      ctx.modelRegistry.refresh({
        providers: ["llama.cpp"],
        allowNetwork: true,
        signal: AbortSignal.timeout(15_000),
      });

    if (event.reason !== "startup") return;
    // pi only re-reads the router's model list on its own when /llama is used, so refresh it on
    // every startup: models added to ~/models or models.ini then show up in /model.
    if (await healthy()) {
      await refreshModels().catch(() => {});
      return;
    }

    ctx.ui.setStatus("llm", "starting llama.cpp router…");
    try {
      startRouter();
      const deadline = Date.now() + 30_000;
      while (Date.now() < deadline && !(await healthy())) {
        await new Promise((r) => setTimeout(r, 500));
      }
      if (!(await healthy())) {
        ctx.ui.notify(`llama.cpp router did not start; see ${join(LOG_DIR, "router.log")}`, "warning");
        return;
      }
      // Re-read the router's model list now that it is reachable.
      await refreshModels();
      ctx.ui.notify("llama.cpp router started", "info");
    } catch (error) {
      ctx.ui.notify(`llama.cpp router failed to start: ${error}`, "warning");
    } finally {
      ctx.ui.setStatus("llm", undefined);
    }
  });
}
