/* Checks the server's JSON before the page trusts it. A field that is missing
 * or the wrong type throws a ParseError naming the field, so "files: null"
 * becomes "Can't load past calls: files is not a list", not a crashed page. */

export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParseError";
  }
}

export type JsonObject = Record<string, unknown>;

export const readObject = (value: unknown, name: string): JsonObject => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ParseError(`${name} is not an object`);
  }
  const fields: JsonObject = { ...value };
  return fields;
};

export const readList = (value: unknown, name: string): unknown[] => {
  if (!Array.isArray(value)) {
    throw new ParseError(`${name} is not a list`);
  }
  return value;
};

export const readString = (fields: JsonObject, key: string): string => {
  const value = fields[key];
  if (typeof value !== "string") {
    throw new ParseError(`${key} is not text`);
  }
  return value;
};

export const readNumber = (fields: JsonObject, key: string): number => {
  const value = fields[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ParseError(`${key} is not a number`);
  }
  return value;
};

export const readBoolean = (fields: JsonObject, key: string): boolean => {
  const value = fields[key];
  if (typeof value !== "boolean") {
    throw new ParseError(`${key} is not true or false`);
  }
  return value;
};

export const readStringList = (fields: JsonObject, key: string): string[] => {
  const values = readList(fields[key], key);
  return values.map((value) => {
    if (typeof value !== "string") {
      throw new ParseError(`${key} has an entry that is not text`);
    }
    return value;
  });
};
