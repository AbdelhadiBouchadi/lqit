import { describe, expect, it } from "vitest";

import { signInSchema, signUpSchema } from "./schemas";

const firstMessage = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }, field: string) =>
  result.error?.issues.find((issue) => issue.path[0] === field)?.message;

const valid = { name: "Salma Bennani", email: "salma@atlas-emballage.ma", password: "motdepasse" };

describe("signUpSchema", () => {
  it("accepts a valid account and trims name and e-mail", () => {
    const result = signUpSchema.parse({ ...valid, name: "  Salma Bennani ", email: " salma@atlas-emballage.ma " });
    expect(result).toEqual(valid);
  });

  it("rejects a 7-character password with validation.passwordTooShort", () => {
    expect(firstMessage(signUpSchema.safeParse({ ...valid, password: "1234567" }), "password")).toBe(
      "validation.passwordTooShort",
    );
  });

  it("accepts exactly 8 and 128 characters, rejects 129", () => {
    expect(signUpSchema.safeParse({ ...valid, password: "a".repeat(8) }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...valid, password: "a".repeat(128) }).success).toBe(true);
    expect(firstMessage(signUpSchema.safeParse({ ...valid, password: "a".repeat(129) }), "password")).toBe(
      "validation.passwordTooLong",
    );
  });

  it("reports an empty password as required first", () => {
    expect(firstMessage(signUpSchema.safeParse({ ...valid, password: "" }), "password")).toBe("validation.required");
  });

  it("rejects an empty or blank name and one over 80 characters", () => {
    expect(firstMessage(signUpSchema.safeParse({ ...valid, name: "   " }), "name")).toBe("validation.required");
    expect(firstMessage(signUpSchema.safeParse({ ...valid, name: "a".repeat(81) }), "name")).toBe("validation.tooLong");
  });

  it("rejects an invalid e-mail with validation.invalidEmail", () => {
    expect(firstMessage(signUpSchema.safeParse({ ...valid, email: "salma@" }), "email")).toBe("validation.invalidEmail");
    expect(firstMessage(signUpSchema.safeParse({ ...valid, email: "" }), "email")).toBe("validation.required");
  });
});

describe("signInSchema", () => {
  it("checks presence only on the password", () => {
    expect(signInSchema.safeParse({ email: valid.email, password: "short" }).success).toBe(true);
    expect(firstMessage(signInSchema.safeParse({ email: valid.email, password: "" }), "password")).toBe(
      "validation.required",
    );
  });
});
