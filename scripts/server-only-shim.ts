// TradeOS — let a command-line script (seed, regrade) load the app's server
// modules.
//
// Many server modules start with `import "server-only"`. Inside the Next.js app
// that import is a guard that stops server code leaking into the browser
// bundle. A plain `tsx` script is not the app, and Node cannot even find the
// module there ("Cannot find module 'server-only'") — which made the seed's
// grading step fail silently, so the demo desk had no saved rule scores. These
// scripts ARE server code, so for this one process the guard is answered with
// this empty file. Nothing in the app itself is affected.

import Module from "node:module";

type Resolver = (request: string, ...rest: unknown[]) => string;

let installed = false;

export function allowServerOnlyImports(): void {
  if (installed) return;
  installed = true;
  const M = Module as unknown as { _resolveFilename: Resolver };
  const original = M._resolveFilename;
  M._resolveFilename = function (this: unknown, request: string, ...rest: unknown[]) {
    if (request === "server-only") return __filename;
    return original.call(this, request, ...rest);
  } as Resolver;
}
