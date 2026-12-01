import { expect, test } from "vitest";
import { describe as describeWorker } from "./index.js";

test("worker boots", () => {
  expect(describeWorker()).toContain("waiting → nudged");
});
