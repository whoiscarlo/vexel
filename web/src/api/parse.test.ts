import { describe, expect, it } from "vitest";
import { ParseError, readBoolean, readNumber, readObject, readString, readStringList } from "./parse";

describe("parse helpers", () => {
  it("read good values", () => {
    const fields = readObject({ name: "k007", minutes: 16, full: false, files: ["a.m4a"] }, "call");
    expect(readString(fields, "name")).toBe("k007");
    expect(readNumber(fields, "minutes")).toBe(16);
    expect(readBoolean(fields, "full")).toBe(false);
    expect(readStringList(fields, "files")).toEqual(["a.m4a"]);
  });

  it("name the field that is wrong", () => {
    const fields = readObject({ files: null, minutes: "16" }, "call");
    expect(() => readStringList(fields, "files")).toThrow("files is not a list");
    expect(() => readNumber(fields, "minutes")).toThrow("minutes is not a number");
    expect(() => readString(fields, "missing")).toThrow(ParseError);
  });

  it("refuse a list or null where an object belongs", () => {
    expect(() => readObject([], "me")).toThrow("me is not an object");
    expect(() => readObject(null, "me")).toThrow("me is not an object");
  });
});
