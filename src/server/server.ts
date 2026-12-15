import { buildBrowser } from "./build-browser";
import { serveMythmeadow } from "./serve";

await serveMythmeadow(await buildBrowser());
