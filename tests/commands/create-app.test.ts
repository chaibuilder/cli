import { describe, expect, it, vi } from "vitest";
import { CliError } from "../../src/core/errors.js";
import { runCreateApp } from "../../src/commands/create-app-run.js";
import { parseEnv } from "../../src/lib/env-file.js";
import {
  createFakeFs,
  createFakeLogger,
  createFakePorts,
  createFakeTemplate,
  createRecordingExec,
  createScriptedPrompts,
  fixedRandomBytes,
} from "../fakes.js";

vi.mock("@libsql/client", () => ({
  createClient: () => ({
    execute: async () => ({ rows: [{ id: "mock-id" }] }),
  }),
}));

vi.mock("pg", () => ({
  Pool: vi.fn().mockImplementation(() => ({
    query: async () => ({ rows: [{ id: "mock-id" }] }),
    end: async () => {},
  })),
}));

vi.mock("../../src/lib/package-manager.js", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/lib/package-manager.js")>();
  return {
    ...actual,
    getInstalledNodeManagers: () => ["pnpm", "npm", "yarn", "bun"],
  };
});

// Files provided by the downloaded template itself (db files, scripts, etc.
// now ship with the template — the CLI no longer copies anything in).
async function seedTemplateFiles(
  fs: ReturnType<typeof createFakeFs>,
  appDir: string,
) {
  await fs.writeFile(`${appDir}/.env.example`, "FOO=1\n");
  await fs.writeFile(`${appDir}/pnpm-lock.yaml`, "");
}

function seededExec(fs: ReturnType<typeof createFakeFs>) {
  return createRecordingExec({
    "pnpm install": { stdout: "", stderr: "", exitCode: 0 },
    "pnpm exec payload migrate": { stdout: "", stderr: "", exitCode: 0 },
    "pnpm exec tsx seed-temp.ts": {
      stdout: '---\n---SEED_RESULT---\n{"userId":1}\n---END_SEED_RESULT---\n',
      stderr: "",
      exitCode: 0,
    },
  });
}

describe("runCreateApp", () => {
  it("happy path local sqlite", async () => {
    const fs = createFakeFs("/work");
    const template = createFakeTemplate();
    template.download = async (_source, dest) => {
      await seedTemplateFiles(fs, dest);
    };
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec(fs),
      prompts: createScriptedPrompts([
        "my-app",
        "sqlite",
        "local",
        "admin@example.com",
        "password123",
      ]),
      randomBytes: fixedRandomBytes(0x22),
      log: createFakeLogger(),
    });

    const state = await runCreateApp(ports, { userAgent: "pnpm/9.0.0" });
    expect(state.appName).toBe("my-app");
    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`));
    expect(env.DATABASE_URL).toBe("file:./local.db");
    expect(env.DATABASE_AUTH_TOKEN).toBeUndefined();
    expect(env.PAYLOAD_SECRET).toBeTruthy();

    // telemetry: cmd:step/action/result events, flushed, no secrets
    const names = ports.telemetry.events.map((e) => e.event);
    expect(names[0]).toBe("create:setup:start");
    expect(names).toContain("create:template_clone:start");
    expect(names).toContain("create:install_deps:finish:success");
    expect(names).toContain("create:db_migration:finish:success");
    expect(names).toContain("create:create_admin_user:finish:success");
    // terminal command-outcome event fires last
    expect(names.at(-1)).toBe("create:done");
    const done = ports.telemetry.events.find((e) => e.event === "create:done")!;
    expect(typeof done.properties.duration_ms).toBe("number");
    // step finish events carry a duration
    const migr = ports.telemetry.events.find(
      (e) => e.event === "create:db_migration:finish:success",
    )!;
    expect(typeof migr.properties.duration_ms).toBe("number");
    // template_clone events carry the template details
    const clone = ports.telemetry.events.find(
      (e) => e.event === "create:template_clone:start",
    )!;
    expect(String(clone.properties.template)).toContain("chaibuilder-starter");
    expect(ports.telemetry.flushed).toBeGreaterThan(0);
    // never leaks the app name, email, or password
    expect(JSON.stringify(ports.telemetry.events)).not.toMatch(
      /my-app|admin@example|password123/,
    );
  });

  it("remote sqlite writes url + auth token", async () => {
    const fs = createFakeFs("/work");
    const template = createFakeTemplate();
    template.download = async (_source, dest) => {
      await seedTemplateFiles(fs, dest);
    };
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec(fs),
      prompts: createScriptedPrompts([
        "remote-app",
        "sqlite",
        "remote",
        "libsql://my-db.turso.io",
        "tok_abc",
        "admin@example.com",
        "password123",
      ]),
    });

    const state = await runCreateApp(ports, { userAgent: "pnpm/9" });
    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`));
    expect(env.DATABASE_URL).toBe("libsql://my-db.turso.io");
    expect(env.DATABASE_AUTH_TOKEN).toBe("tok_abc");
  });

  it("happy path postgres", async () => {
    const fs = createFakeFs("/work");
    const template = createFakeTemplate();
    let capturedSource: string | undefined;
    template.download = async (source, dest) => {
      capturedSource = source;
      await seedTemplateFiles(fs, dest);
    };
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec(fs),
      prompts: createScriptedPrompts([
        "pg-app",
        "postgres",
        "postgres://user:pass@host:5432/db",
        "admin@example.com",
        "password123",
      ]),
    });

    const state = await runCreateApp(ports, { userAgent: "pnpm/9.0.0" });
    expect(state.dbChoice).toBe("postgres");
    expect(capturedSource).toContain("#postgres");

    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`));
    expect(env.DATABASE_URL).toBe("postgres://user:pass@host:5432/db");
    expect(env.DATABASE_AUTH_TOKEN).toBeUndefined();
  });

  it("migrate failure", async () => {
    const fs = createFakeFs("/work");
    const template = createFakeTemplate();
    template.download = async (_s, dest) => {
      await seedTemplateFiles(fs, dest);
    };
    const exec = createRecordingExec({
      "pnpm install": { stdout: "", stderr: "", exitCode: 0 },
      "pnpm exec payload migrate": {
        stdout: "",
        stderr: "migrate boom",
        exitCode: 1,
      },
      "pnpm exec tsx seed-temp.ts": {
        stdout: '---\n---SEED_RESULT---\n{"userId":1}\n---END_SEED_RESULT---\n',
        stderr: "",
        exitCode: 0,
      },
    });
    const ports = createFakePorts({
      fs,
      template,
      exec,
      prompts: createScriptedPrompts([
        "fail-app",
        "sqlite",
        "local",
        "admin@example.com",
        "password123",
      ]),
    });

    await expect(runCreateApp(ports, { userAgent: "pnpm/9" })).rejects.toThrow(
      /process\.exit/,
    );

    // telemetry emits the step's finish/error with sanitized details, then flushes
    const failed = ports.telemetry.events.find(
      (e) => e.event === "create:db_migration:finish:error",
    );
    expect(failed).toBeTruthy();
    expect(failed!.properties.error_type).toBe("CliError");
    expect(typeof failed!.properties.error).toBe("string");
    expect(failed!.properties.code).toBe("MIGRATION_FAILED");
    // db_migration/start fired before it failed
    expect(ports.telemetry.events.map((e) => e.event)).toContain(
      "create:db_migration:start",
    );
    // terminal command-outcome event fires on failure too
    const outcome = ports.telemetry.events.find(
      (e) => e.event === "create:failed",
    )!;
    expect(outcome).toBeTruthy();
    expect(outcome.properties.error_type).toBe("CliError");
    expect(outcome.properties.code).toBe("MIGRATION_FAILED"); // propagated from the failed step
    expect(ports.telemetry.events.map((e) => e.event)).not.toContain(
      "create:done",
    );
    expect(ports.telemetry.flushed).toBeGreaterThan(0);
  });

  it("a real failure inside a step group emits that group’s finish/error", async () => {
    const fs = createFakeFs("/work");
    const template = createFakeTemplate();
    template.download = async (_s, dest) => {
      await seedTemplateFiles(fs, dest);
    };
    // migrate ok, but the seed script fails → create_admin_user group throws
    const exec = createRecordingExec({
      "pnpm install": { stdout: "", stderr: "", exitCode: 0 },
      "pnpm exec payload migrate": { stdout: "", stderr: "", exitCode: 0 },
      "pnpm exec tsx seed-temp.ts": {
        stdout: "",
        stderr: "seed boom",
        exitCode: 1,
      },
    });
    const ports = createFakePorts({
      fs,
      template,
      exec,
      prompts: createScriptedPrompts([
        "seed-fail",
        "sqlite",
        "local",
        "admin@example.com",
        "password123",
      ]),
    });
    await expect(runCreateApp(ports, { userAgent: "pnpm/9" })).rejects.toThrow(
      /process\.exit/,
    );
    const names = ports.telemetry.events.map((e) => e.event);
    expect(names).toContain("create:create_admin_user:start");
    expect(names).toContain("create:create_admin_user:finish:error");
    expect(names).not.toContain("create:create_admin_user:finish:success");
    const err = ports.telemetry.events.find(
      (e) => e.event === "create:create_admin_user:finish:error",
    )!;
    expect(err.properties.error_type).toBeTruthy();
  });

  it("a cancelled prompt emits the step start but no finish event", async () => {
    const fs = createFakeFs("/work");
    const ports = createFakePorts({
      fs,
      // cancel at the very first prompt (app name)
      prompts: createScriptedPrompts([Symbol.for("clack.cancelled")]),
    });
    await expect(runCreateApp(ports, { userAgent: "pnpm/9" })).rejects.toThrow(
      /process\.exit/,
    );
    const names = ports.telemetry.events.map((e) => e.event);
    expect(names).toContain("create:setup:start");
    expect(
      names.filter((n) => n.startsWith("create:setup:finish")),
    ).toHaveLength(0);
    // a user cancel is not an outcome — neither done nor failed
    expect(names).not.toContain("create:done");
    expect(names).not.toContain("create:failed");
  });
});
