import { afterEach, describe, expect, it, vi } from "vitest";
import { CliError } from "../../src/core/errors.js";
import type { WizardState } from "../../src/core/context.js";
import { chooseDatabase } from "../../src/steps/choose-database.js";
import { createFakePorts, createScriptedPrompts } from "../fakes.js";

vi.mock("@libsql/client", () => ({
  createClient: () => ({
    execute: async () => ({ rows: [] }),
  }),
}));

let pgQueryImpl: () => Promise<unknown> = async () => ({ rows: [] });
vi.mock("pg", () => ({
  Pool: vi.fn().mockImplementation(() => ({
    query: () => pgQueryImpl(),
    end: async () => {},
  })),
}));

afterEach(() => {
  pgQueryImpl = async () => ({ rows: [] });
});

const base: WizardState = {
  appName: "app",
  appDir: "/tmp/app",
  packageManager: "pnpm",
  dbChoice: "sqlite",
  databaseUrl: "",
};

describe("chooseDatabase", () => {
  it("local file", async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(["sqlite", "local"]),
    });
    const patch = await chooseDatabase(base, ports);
    expect(patch).toEqual({
      dbChoice: "sqlite",
      databaseUrl: "file:./local.db",
      databaseAuthToken: undefined,
    });
  });

  it("remote with url + auth token", async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts([
        "sqlite",
        "remote",
        "libsql://my-db.turso.io",
        "tok_123",
      ]),
    });
    const patch = await chooseDatabase(base, ports);
    expect(patch).toEqual({
      dbChoice: "sqlite",
      databaseUrl: "libsql://my-db.turso.io",
      databaseAuthToken: "tok_123",
    });
  });

  it("remote with blank token omits token", async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts([
        "sqlite",
        "remote",
        "libsql://my-db.turso.io",
        "  ",
      ]),
    });
    const patch = await chooseDatabase(base, ports);
    expect(patch.databaseUrl).toBe("libsql://my-db.turso.io");
    expect(patch.databaseAuthToken).toBeUndefined();
  });

  it("rejects a bad remote url via validate", async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts([
        "sqlite",
        "remote",
        "mysql://localhost/db",
        "tok",
      ]),
    });
    await expect(chooseDatabase(base, ports)).rejects.toBeInstanceOf(Error);
  });

  it("throws on cancel", async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(["CANCEL"]),
    });
    await expect(chooseDatabase(base, ports)).rejects.toBeInstanceOf(CliError);
  });

  it("postgres: only asks for a url (no local option, no token) and verifies the connection", async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts([
        "postgres",
        "postgres://user:pass@host:5432/db",
      ]),
    });
    const patch = await chooseDatabase(base, ports);
    expect(patch).toEqual({
      dbChoice: "postgres",
      databaseUrl: "postgres://user:pass@host:5432/db",
      databaseAuthToken: undefined,
    });
  });

  it("postgres: rejects a bad url via validate", async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(["postgres", "mysql://localhost/db"]),
    });
    await expect(chooseDatabase(base, ports)).rejects.toBeInstanceOf(Error);
  });

  it("postgres: surfaces a connection failure as a CliError", async () => {
    pgQueryImpl = async () => {
      throw new Error("connection refused");
    };
    const ports = createFakePorts({
      prompts: createScriptedPrompts([
        "postgres",
        "postgres://user:pass@host:5432/db",
      ]),
    });
    await expect(chooseDatabase(base, ports)).rejects.toBeInstanceOf(CliError);
  });
});
