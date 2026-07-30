import type { Step } from "../core/context.js";
import { CliError } from "../core/errors.js";
import crypto from "crypto";
import pc from "picocolors";
import { findUserIdByEmail, openDb } from "../lib/app-record.js";
import { localDbPath } from "../lib/sqlite-url.js";

export const setupAppAndUser: Step = async (ctx, ports) => {
  ports.log.message(
    pc.dim("This account lets you log in and manage your site."),
  );
  const email = await ports.prompts.text({
    message: "Admin email",
    placeholder: "admin@example.com",
    validate: (v) => {
      const s = String(v || "").trim();
      if (!s) return "Email is required";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
        return "Please enter a valid email address";
      return undefined;
    },
  });
  if (ports.prompts.isCancel(email)) throw new CliError("Cancelled");

  let userExists = false;

  // For a local sqlite file, only check once migrations have created it.
  const localPath = localDbPath(ctx.appDir, ctx.databaseUrl, ports.fs.join);
  const canCheck = !localPath || (await ports.fs.exists(localPath));

  if (canCheck) {
    let client: ReturnType<typeof openDb> | undefined;
    try {
      client = openDb(ports.fs, ctx.appDir, {
        databaseUrl: ctx.databaseUrl,
        databaseAuthToken: ctx.databaseAuthToken,
      });
      userExists = (await findUserIdByEmail(client, String(email))) !== null;
    } catch (err) {
      // ignore connection or query errors for this pre-check
    } finally {
      // Don't leave a WAL-holding handle open on the local file.
      try {
        client?.close?.();
      } catch {}
    }
  }

  const message = userExists
    ? "Password (this account already exists — enter it to continue)"
    : "Password";

  const password = await ports.prompts.password({
    message,
    validate: (v) => {
      const s = String(v || "").trim();
      if (!s) return "Password is required";
      if (s.length < 4) return "Password must be at least 4 characters";
      return undefined;
    },
  });
  if (ports.prompts.isCancel(password)) throw new CliError("Cancelled");

  // Generate a random payload API token
  const payloadToken = crypto.randomBytes(24).toString("hex");

  return {
    adminEmail: String(email).trim(),
    adminPassword: String(password).trim(),
    payloadToken,
  };
};
