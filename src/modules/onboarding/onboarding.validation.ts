import { z } from "zod";
import { collegeSchema, startupStageSchema } from "../../shared/validation/common.schemas.ts";
import { COMPANION_IDS } from "../../shared/constants/index.ts";
import { pastWorkSchema } from "../profiles/profile.validation.ts";
import type { ProfileRole } from "../../shared/types/database.types.ts";

/**
 * Zod validation schemas and types for onboarding steps.
 */

export const roleSelectionSchema = z.object({
  role: z.enum(["FOUNDER", "JOINER", "BOTH"]),
});

export const profileSetupSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Full Name is required.")
    .max(80, "Full Name cannot exceed 80 characters."),
  college: collegeSchema,
  city: z
    .string()
    .trim()
    .max(80, "City cannot exceed 80 characters.")
    .optional(),
  bio: z
    .string()
    .trim()
    .max(280, "Bio cannot exceed 280 characters.")
    .optional(),
  startupName: z.string().trim().max(100).optional(),
  stage: z.union([z.literal(""), startupStageSchema]).optional(),
  skills: z.union([z.array(z.string().trim().min(1).max(40)), z.string()]).optional(),
  year: z.string().trim().max(40).optional(),
  branch: z.string().trim().max(100).optional(),
  hoursPerWeek: z.coerce
    .number()
    .int("Hours per week must be a whole number.")
    .min(1, "Hours per week must be at least 1.")
    .max(80, "Hours per week cannot exceed 80.")
    .nullable()
    .optional(),
  currentGoal: z.string().trim().max(140).optional(),
  pastWork: z.array(pastWorkSchema).max(10).optional(),
  interests: z.union([z.array(z.string()), z.string()]).optional(),
  lookingFor: z.union([z.array(z.string()), z.string()]).optional(),
});

export const companionSelectionSchema = z.object({
  companion: z.enum(COMPANION_IDS).nullable(),
});

export type ProfileSetupPayload = z.infer<typeof profileSetupSchema>;
export type CompanionSelectionPayload = z.infer<typeof companionSelectionSchema>;

export function validateRoleSelection(role: any): ProfileRole {
  const result = roleSelectionSchema.parse({ role });
  return result.role as ProfileRole;
}

export function validateProfileSetupPayload(body: any): ProfileSetupPayload {
  return profileSetupSchema.parse(body || {});
}
