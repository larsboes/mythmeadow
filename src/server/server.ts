import { buildBrowser } from "./build-browser";
import { serveFablefurrow } from "./serve";

await serveFablefurrow(await buildBrowser());
