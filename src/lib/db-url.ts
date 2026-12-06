// TradeOS — where the database actually is.
//
// Prisma's own tools (db push, seed, studio) read a relative SQLite address such
// as `file:./dev.db` against the `prisma/` folder, so they use prisma/dev.db.
// The running app did not: once Next.js bundles the Prisma client, the client
// reads the same address against its own folder and quietly opens (and
// creates) an empty node_modules/.prisma/client/dev.db — sign-up then fails
// with "table main.User does not exist". This turns a relative SQLite address
// into an absolute one inside `prisma/`, so the app and the tools always share
// one file.
//
// Only a relative `file:` address is touched. Postgres (production) and
// absolute file paths come back exactly as given.

import path from "node:path";

export function resolveDatabaseUrl(
  url: string | undefined,
  cwd: string = process.cwd()
): string | undefined {
  if (!url || !url.startsWith("file:")) return url;
  const rest = url.slice("file:".length);
  const q = rest.indexOf("?");
  const filePart = q === -1 ? rest : rest.slice(0, q);
  const query = q === -1 ? "" : rest.slice(q);
  if (filePart === "" || path.isAbsolute(filePart)) return url;
  return `file:${path.resolve(cwd, "prisma", filePart)}${query}`;
}
