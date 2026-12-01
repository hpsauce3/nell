import { expect, test } from "vitest";
import { describe as describeService } from "./index.js";

test("service boots", () => {
  expect(describeService()).toContain("ask_first");
});
