import { z } from "zod";

import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./constants";

/** Every message is a key under `validation.*` in fr.json; FieldError translates it (docs/08-i18n.md §5). */
const email = z
  .string()
  .trim()
  .min(1, { message: "validation.required" })
  .pipe(z.email({ message: "validation.invalidEmail" }));

export const signInSchema = z.object({
  email,
  // Sign-in checks presence only: the length rules belong to sign-up, and an old password must still get through.
  password: z.string().min(1, { message: "validation.required" }),
});

export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { message: "validation.required" })
    .max(NAME_MAX_LENGTH, { message: "validation.tooLong" }),
  email,
  password: z
    .string()
    .min(1, { message: "validation.required" })
    .min(PASSWORD_MIN_LENGTH, { message: "validation.passwordTooShort" })
    .max(PASSWORD_MAX_LENGTH, { message: "validation.passwordTooLong" }),
});

export type SignInValues = z.infer<typeof signInSchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;
