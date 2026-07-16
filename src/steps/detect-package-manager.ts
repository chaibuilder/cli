import type { Step } from "../core/context.js";
import {
  detectPackageManager,
  getInstalledNodeManagers,
  isCorepackAvailable,
} from "../lib/package-manager.js";
import { CliError } from "../core/errors.js";
import pc from "picocolors";

export const detectPm: Step = async (ctx, ports) => {
  const userAgent = ctx.userAgent ?? process.env.npm_config_user_agent;
  const lockfiles = {
    pnpm: await ports.fs.exists(ports.fs.join(ctx.appDir, "pnpm-lock.yaml")),
    npm: await ports.fs.exists(ports.fs.join(ctx.appDir, "package-lock.json")),
    yarn: await ports.fs.exists(ports.fs.join(ctx.appDir, "yarn.lock")),
    bun: await ports.fs.exists(ports.fs.join(ctx.appDir, "bun.lockb")),
  };
  // Lockfile wins over the invoking tool, so we honor the manager the template
  // is actually locked with (pnpm for this template) instead of npx's npm.
  const detected = detectPackageManager(userAgent, lockfiles);
  const installed = getInstalledNodeManagers();

  // The locked manager is installed — use it directly.
  if (installed.includes(detected)) {
    return { packageManager: detected, packageManagerVia: "direct" as const };
  }

  // Not installed. pnpm/yarn can be provisioned on demand via corepack (bundled
  // with Node), so we still honor the lockfile without a global install.
  if ((detected === "pnpm" || detected === "yarn") && isCorepackAvailable()) {
    ports.log.note(pc.dim(`${detected} not installed — using corepack`));
    return { packageManager: detected, packageManagerVia: "corepack" as const };
  }

  // Last resort: fall back to an installed manager (prefer npm), and warn that
  // the lockfile can't be honored.
  const fallback = installed.includes("npm") ? "npm" : installed[0];
  if (!fallback) {
    throw new CliError("No package manager found. Please install Node.js (it bundles npm).");
  }
  if (fallback !== detected) {
    ports.log.warn(
      `${detected} isn't available; falling back to ${fallback}. The ${detected} lockfile will be ignored, so installed versions may differ from what the template pins.`,
    );
  }
  return { packageManager: fallback, packageManagerVia: "direct" as const };
};
