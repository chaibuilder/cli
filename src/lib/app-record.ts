import { randomUUID } from "node:crypto";
import { createClient } from "@libsql/client";
import {
  DEFAULT_APP_THEME,
  DEFAULT_BLOCKS,
  getDefaultHomeSeo,
} from "../constants.js";
import type { FsPort } from "../core/adapters.js";
import { localDbPath } from "./sqlite-url.js";

export type LibsqlClient = ReturnType<typeof createClient>;

export type DbConfig = { databaseUrl: string; databaseAuthToken?: string };

/** Open a libSQL client; a relative `file:` URL is resolved against appDir. */
export function openDb(
  fs: FsPort,
  appDir: string,
  cfg: DbConfig,
): LibsqlClient {
  const localPath = localDbPath(appDir, cfg.databaseUrl, fs.join);
  const url = localPath ? `file:${localPath}` : cfg.databaseUrl;
  return createClient({ url, authToken: cfg.databaseAuthToken });
}

export type AppSummary = { id: string; name: string };

/** All apps in the database, for `switch-app`. */
export async function listApps(client: LibsqlClient): Promise<AppSummary[]> {
  const res = await client.execute("SELECT id, name FROM apps ORDER BY name");
  return res.rows.map((r) => ({
    id: String(r.id),
    name: r.name == null ? String(r.id) : String(r.name),
  }));
}

/** Look up a user id by email; null if no such user. */
export async function findUserIdByEmail(
  client: LibsqlClient,
  email: string,
): Promise<string | null> {
  const res = await client.execute({
    sql: "SELECT id FROM users WHERE email = ? LIMIT 1",
    args: [email],
  });
  const id = res.rows[0]?.id;
  return id == null ? null : String(id);
}

/**
 * Insert a new app into the existing database: `apps`, `apps_online`, `app_users`,
 * and a default homepage (`app_pages` + `app_pages_online`). Single source of truth
 * shared by `create` (first app) and `new-app` (subsequent apps). Returns the new
 * app id — the value written to CHAIBUILDER_APP_KEY.
 */
export async function createAppRecord(
  client: LibsqlClient,
  opts: { appName: string; userId: string },
): Promise<{ appId: string }> {
  const { appName, userId } = opts;
  const theme = JSON.stringify(DEFAULT_APP_THEME);

  const appsResult = await client.execute({
    sql: `INSERT INTO apps (id, name, user, theme, fallbackLang) VALUES (?, ?, ?, ?, ?) RETURNING id`,
    args: [randomUUID(), appName, userId, theme, "en"],
  });
  const appId = appsResult.rows[0]?.id as string;
  if (!appId) throw new Error("Failed to retrieve appId after insert");

  await client.execute({
    sql: `INSERT INTO apps_online (id, name, user, theme, fallbackLang) VALUES (?, ?, ?, ?, ?)`,
    args: [appId, appName, userId, theme, "en"],
  });
  await client.execute({
    sql: `INSERT INTO app_users (id, user, app, role, permissions) VALUES (?, ?, ?, ?, ?)`,
    args: [randomUUID(), userId, appId, "admin", JSON.stringify(["*"])],
  });

  const pageId = randomUUID();
  const homeSeo = JSON.stringify(getDefaultHomeSeo(appName));
  const blocks = JSON.stringify(DEFAULT_BLOCKS);
  await client.execute({
    sql: `INSERT INTO app_pages (id, app, slug, name, pageType, seo, blocks, online) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [pageId, appId, "/", "Home", "page", homeSeo, blocks, true],
  });
  await client.execute({
    sql: `INSERT INTO app_pages_online (id, app, slug, name, pageType, seo, blocks, online) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [pageId, appId, "/", "Home", "page", homeSeo, blocks, true],
  });

  return { appId };
}
