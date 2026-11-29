import { describe, expect, it } from "vitest";
import { toLoginName } from "./api";

describe("toLoginName", () => {
  it("ignores spaces and capitals", () => {
    expect(toLoginName("  K007 ")).toBe("k007");
  });
});
