import type { Step } from "../core/context.js";
import { CliError } from "../core/errors.js";
import { upsertEnv } from "../lib/env-file.js";
import pc from "picocolors";
import { createAppRecord, openDb, type DbClient } from "../lib/app-record.js";

export const seedDb: Step = async (ctx, ports) => {
  if (!ctx.adminEmail || !ctx.adminPassword) return {};

  const spinner = ports.log.spinner();
  spinner.start("Creating admin user");

  let configImportPath = "./src/payload.config.ts";
  if (
    !(await ports.fs.exists(
      ports.fs.join(ctx.appDir, "src", "payload.config.ts"),
    ))
  ) {
    configImportPath = "./payload.config.ts";
  }

  const scriptContent = `
import 'dotenv/config'
import { getPayload } from 'payload'
import config from '${configImportPath}'

async function seed() {
  const payload = await getPayload({ config })

  // 1. Authenticate or Create User
  let userId;

  const existingUsers = await payload.find({
    collection: 'users',
    where: { email: { equals: process.env.ADMIN_EMAIL } }
  })

  if (existingUsers.totalDocs > 0) {
    try {
      const { user } = await payload.login({
        collection: 'users',
        data: {
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD
        }
      })
      userId = user.id
    } catch (err) {
      throw new Error('Invalid password for existing user')
    }
  } else {
    const user = await payload.create({
      collection: 'users',
      data: {
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
        apiKey: process.env.PAYLOAD_API_TOKEN,
      }
    })
    userId = user.id
  }
  console.log('---SEED_RESULT---')
  console.log(JSON.stringify({ userId }))
  console.log('---END_SEED_RESULT---')
}

seed().then(() => {
  process.exit(0)
}).catch((err) => {
  console.error(err.message)
  process.exit(1)
})
  `;

  const tempScriptPath = ports.fs.join(ctx.appDir, "seed-temp.ts");
  await ports.fs.writeFile(tempScriptPath, scriptContent);

  let userId: number | string | undefined = undefined;

  try {
    const { cmd, args } = await import("../lib/package-manager.js").then((m) =>
      m.execArgs(ctx.packageManager, ["tsx", "seed-temp.ts"]),
    );

    const result = await ports.exec.run(cmd, args, {
      cwd: ctx.appDir,
      env: {
        ...process.env,
        ADMIN_EMAIL: ctx.adminEmail,
        ADMIN_PASSWORD: ctx.adminPassword,
        APP_NAME: ctx.appName,
        PAYLOAD_API_TOKEN: ctx.payloadToken || "",
      },
    });

    if (result.exitCode !== 0) {
      throw new Error(result.stderr || result.stdout);
    }

    const output = result.stdout || "";
    const match = output.match(
      /---SEED_RESULT---\n(.*)\n---END_SEED_RESULT---/,
    );
    if (match && match[1]) {
      const parsed = JSON.parse(match[1]);
      userId = parsed.userId;
    } else {
      throw new Error("Failed to extract user ID from payload script");
    }
  } catch (err: any) {
    spinner.error("Failed to configure payload user");
    throw new CliError(String(err.message));
  } finally {
    try {
      await ports.fs.writeFile(tempScriptPath, "");
    } catch (e) {}
  }

  spinner.stop("Admin user created");

  // 2. Finalize: native sqlite inserts for apps, apps_online, app_users, pages
  ports.log.message(pc.bold("[3/3] Finalizing"));
  const finalizeSpinner = ports.log.spinner();
  finalizeSpinner.start("Setting up your app");

  if (userId) {
    let client: DbClient | undefined;
    try {
      finalizeSpinner.message("Creating your app");
      client = openDb(ports.fs, ctx.appDir, {
        databaseUrl: ctx.databaseUrl,
        databaseAuthToken: ctx.databaseAuthToken,
      });
      const { appId } = await createAppRecord(client, {
        appName: ctx.appName,
        userId: String(userId),
      });

      const envPath = ports.fs.join(ctx.appDir, ".env");
      if (await ports.fs.exists(envPath)) {
        const envContent = await ports.fs.readFile(envPath);
        await ports.fs.writeFile(
          envPath,
          upsertEnv(envContent, { CHAIBUILDER_APP_KEY: appId }),
        );
      }

      finalizeSpinner.message("Final setup");
    } catch (err: any) {
      finalizeSpinner.error("Failed to configure database tables");
      throw new CliError("SQL Error: " + String(err.message));
    } finally {
      // Release the connection so the finalize step can checkpoint the WAL
      // into the main file with no other handle holding it open.
      try {
        client?.close?.();
      } catch {}
    }
  }

  finalizeSpinner.stop("Database entries configured");
  return {};
};
