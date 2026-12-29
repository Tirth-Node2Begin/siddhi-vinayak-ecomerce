import { z } from "zod";
import type { PermissionKey } from "../permissions";
import { requiredText } from "./common";

export const roleSchema = z.object({
  name: requiredText(60),
  description: z
    .string()
    .trim()
    .max(200, "Use at most 200 characters.")
    .transform((text) => text || null),
  /** In the order of PERMISSIONS */
  permissionKeys: z.array(z.custom<PermissionKey>()).min(1, "Choose at least one permission."),
});

export type RoleForm = z.input<typeof roleSchema>;
export type RoleValues = z.output<typeof roleSchema>;
