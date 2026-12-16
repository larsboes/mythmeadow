/** The production server with the run's shared browser build instead of a build at startup. Bun only. */
import { serveMythmeadow } from "../src/server/serve";
import { sharedBuildVariable } from "./global-setup";
import { readBrowserFiles } from "./shared-build";

const dir = process.env[sharedBuildVariable];
if (!dir) throw new Error(`${sharedBuildVariable} is not set.`);
await serveMythmeadow(await readBrowserFiles(dir));
