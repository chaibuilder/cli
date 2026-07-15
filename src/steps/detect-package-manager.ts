import type { Step, PackageManager } from "../core/context.js";
import {
  detectPackageManager,
  getInstalledNodeManagers,
} from "../lib/package-manager.js";
import { CliError } from "../core/errors.js";

export const detectPm: Step = async (ctx, ports) => {
  const userAgent = ctx.userAgent ?? process.env.npm_config_user_agent;
  const lockfiles = {
    pnpm: await ports.fs.exists(ports.fs.join(ctx.appDir, "pnpm-lock.yaml")),
    npm: await ports.fs.exists(ports.fs.join(ctx.appDir, "package-lock.json")),
    yarn: await ports.fs.exists(ports.fs.join(ctx.appDir, "yarn.lock")),
    bun: await ports.fs.exists(ports.fs.join(ctx.appDir, "bun.lockb")),
  };
  let packageManager = detectPackageManager(userAgent, lockfiles);

  const installedManagers = getInstalledNodeManagers();
  if (installedManagers.length === 0) {
    throw new CliError(
      "No package manager found. Please install npm in your system.",
    );
  }

  if (packageManager && installedManagers.includes(packageManager)) {
    // Keep the detected one
  } else if (installedManagers.length === 1) {
    packageManager = installedManagers[0]!;
  } else {
    packageManager = (await ports.prompts.select({
      message: "Which package manager would you like to use?",
      options: installedManagers.map((pm) => ({ value: pm, label: pm })),
      initialValue: installedManagers[0],
    })) as PackageManager;
  }

  return { packageManager };
};
