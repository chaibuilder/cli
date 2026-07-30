import pc from "picocolors";
import type { Ports } from "../core/adapters.js";
import type { Step, WizardState } from "../core/context.js";
import { CliError } from "../core/errors.js";
import { runSteps } from "../core/run-steps.js";
import { getTemplateSource } from "../constants.js";
import {
  errorCode,
  errorDetails,
  stepEvent,
  tagCode,
} from "../lib/telemetry.js";
import { checkUpdate } from "../steps/check-update.js";
import { chooseDatabase } from "../steps/choose-database.js";
import { detectPm } from "../steps/detect-package-manager.js";
import { downloadTemplate } from "../steps/download-template.js";
import { finalizeLocalDb } from "../steps/finalize-local-db.js";
import { initGit } from "../steps/init-git.js";
import { installDeps } from "../steps/install-deps.js";
import { outro } from "../steps/outro.js";
import { promptAppName } from "../steps/prompt-app-name.js";
import { runMigrations } from "../steps/run-migrations.js";
import { seedDb } from "../steps/seed-db.js";
import { setupAppAndUser } from "../steps/setup-app-and-user.js";
import { writeEnv } from "../steps/write-env.js";
import { introMessage } from "../ui/messages.js";

const CMD = "create";
type PropsFn = (state: WizardState) => Record<string, unknown>;

// A user Ctrl-C is not a failure — steps surface it as CliError('Cancelled').
function isCancellation(ports: Ports, err: unknown): boolean {
  return (
    ports.prompts.isCancel(err) ||
    (err instanceof CliError && err.message === "Cancelled")
  );
}

function tracked(step: string, fn: Step, propsFn?: PropsFn): Step {
  return async (ctx, ports) => {
    const startedAt = Date.now();
    ports.telemetry.capture(stepEvent(CMD, step, "start"), propsFn?.(ctx));
    try {
      const patch = await fn(ctx, ports);
      if (ports.prompts.isCancel(patch)) return patch;
      ports.telemetry.capture(stepEvent(CMD, step, "finish", "success"), {
        ...propsFn?.({ ...ctx, ...patch }),
        duration_ms: Date.now() - startedAt,
      });
      return patch;
    } catch (err) {
      if (isCancellation(ports, err)) throw err;
      const code = errorCode(step);
      ports.telemetry.capture(stepEvent(CMD, step, "finish", "error"), {
        ...propsFn?.(ctx),
        ...errorDetails(err),
        code,
        duration_ms: Date.now() - startedAt,
      });
      tagCode(err, code);
      throw err;
    }
  };
}

function trackedSequence(step: string, fns: Step[], propsFn?: PropsFn): Step {
  return async (ctx, ports) => {
    const startedAt = Date.now();
    ports.telemetry.capture(stepEvent(CMD, step, "start"), propsFn?.(ctx));
    let state = ctx;
    try {
      for (const fn of fns) {
        const patch = await fn(state, ports);
        if (ports.prompts.isCancel(patch)) return patch;
        state = { ...state, ...patch };
      }
      ports.telemetry.capture(stepEvent(CMD, step, "finish", "success"), {
        ...propsFn?.(state),
        duration_ms: Date.now() - startedAt,
      });
      return state;
    } catch (err) {
      if (isCancellation(ports, err)) throw err;
      const code = errorCode(step);
      ports.telemetry.capture(stepEvent(CMD, step, "finish", "error"), {
        ...propsFn?.(ctx),
        ...errorDetails(err),
        code,
        duration_ms: Date.now() - startedAt,
      });
      tagCode(err, code);
      throw err;
    }
  };
}

const phaseHeader =
  (title: string): Step =>
  async (_ctx, ports) => {
    ports.log.message(pc.bold(title));
    return {};
  };

const templateProps: PropsFn = (state) => ({
  template: getTemplateSource(state.dbChoice),
});

export const createAppSteps = [
  checkUpdate,
  trackedSequence("setup", [
    promptAppName,
    phaseHeader("[1/3] Database setup"),
    chooseDatabase,
  ]),
  tracked("template_clone", downloadTemplate, templateProps),
  detectPm,
  writeEnv,
  tracked("install_deps", installDeps),
  tracked("db_migration", runMigrations),
  trackedSequence("create_admin_user", [
    phaseHeader("[2/3] Create admin user"),
    setupAppAndUser,
    seedDb,
  ]),
  finalizeLocalDb,
  initGit,
  outro,
];

export async function runCreateApp(
  ports: Ports,
  initial?: Partial<WizardState>,
): Promise<WizardState> {
  ports.log.intro(introMessage());
  const state: WizardState = {
    appName: "",
    appDir: "",
    packageManager: "pnpm",
    dbChoice: "sqlite",
    databaseUrl: "",
    cwd: ports.fs.cwd(),
    ...initial,
  };
  const startedAt = Date.now();
  const final = await runSteps(createAppSteps, state, ports, {
    cmd: CMD,
    startedAt,
  });
  ports.telemetry.capture(`${CMD}:done`, {
    duration_ms: Date.now() - startedAt,
  });
  await ports.telemetry.flush();
  return final;
}
