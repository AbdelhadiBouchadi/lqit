import { DrizzleQueryError } from "drizzle-orm/errors";
import { describe, expect, it } from "vitest";

import { isUniqueViolation, PG_UNIQUE_VIOLATION } from "./db-errors";

/** Shape of the Neon driver error: an Error with a SQLSTATE `code`. */
const pgError = (code: string) => Object.assign(new Error("db error"), { code });

describe("isUniqueViolation", () => {
  it("detects a bare driver error with code 23505", () => {
    expect(isUniqueViolation(pgError(PG_UNIQUE_VIOLATION))).toBe(true);
  });

  it("detects 23505 wrapped by Drizzle in DrizzleQueryError.cause", () => {
    const wrapped = new DrizzleQueryError("insert into leads …", [], pgError(PG_UNIQUE_VIOLATION));
    expect(isUniqueViolation(wrapped)).toBe(true);
  });

  it("ignores other Postgres errors", () => {
    expect(isUniqueViolation(pgError("23503"))).toBe(false); // foreign key violation
    expect(isUniqueViolation(new DrizzleQueryError("…", [], pgError("23514")))).toBe(false); // check violation
  });

  it("ignores values that are not database errors", () => {
    expect(isUniqueViolation(new Error("network down"))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
    expect(isUniqueViolation("23505")).toBe(false);
    expect(isUniqueViolation({ code: 23505 })).toBe(false); // number, not the SQLSTATE string
  });

  it("stops on a cyclic cause chain", () => {
    const a: { cause?: unknown } = {};
    const b = { cause: a };
    a.cause = b;
    expect(isUniqueViolation(a)).toBe(false);
  });
});
