import { z } from "zod";
import { email, mobile, requiredText } from "./common";

export const staffSchema = z.object({
  name: requiredText(120),
  email,
  mobile: z
    .string()
    .transform((text) => text.trim() || null)
    .pipe(mobile.nullable()),
  roleId: z.string().min(1, "Choose a role."),
});

/** The email is the login name and stays. */
export const staffChangesSchema = staffSchema.omit({ email: true });

export type StaffForm = z.input<typeof staffSchema>;

/** The rules of Passwords.php. Only the server knows the common passwords. */
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Fill in this field."),
    newPassword: z
      .string()
      .min(1, "Fill in this field.")
      .refine((text) => !text.includes("\0"), "Remove the hidden characters.")
      .refine(
        (text) => new TextEncoder().encode(text).length <= 72,
        "Use a shorter password: at most 72 letters and digits. Hindi letters and emoji count as 3 or 4.",
      )
      // [...text] counts an emoji once, like PHP
      .refine((text) => [...text].length >= 8, "Use at least 8 characters."),
    confirmation: z.string().min(1, "Fill in this field."),
  })
  .refine(({ currentPassword, newPassword }) => newPassword !== currentPassword, {
    path: ["newPassword"],
    message: "Choose a password that is different from the current one.",
  })
  .refine(({ newPassword, confirmation }) => confirmation === newPassword, {
    path: ["confirmation"],
    message: "This is not the same as the new password.",
  });

export type PasswordChangeForm = z.infer<typeof passwordChangeSchema>;
