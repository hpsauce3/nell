// Build step: writes dist/tokens.css for the web app.
import { writeFileSync } from "node:fs";
import { tokensCss } from "./css.js";

writeFileSync(new URL("./tokens.css", import.meta.url), tokensCss());
