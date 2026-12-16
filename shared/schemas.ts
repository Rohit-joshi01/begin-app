import { z } from "zod";
import collegesJson from "./colleges.json";

export interface CollegeOption {
  name: string;
  city: string;
}

export const COLLEGES: CollegeOption[] = collegesJson;
export const COLLEGE_NAMES = COLLEGES.map((c) => c.name);

export const STUDY_YEARS = [
  "First year",
  "Second year",
  "Third year",
  "Final year",
  "Postgrad",
] as const;

export const STARTUP_STAGES = [
  "Idea",
  "Building",
  "Launched",
  "Users",
] as const;

export const COMPANIONS = [
  { id: "you", name: "You", trait: "Steady", tone: "tomato" },
  { id: "meera", name: "Meera", trait: "Curious", tone: "paper" },
  { id: "dev", name: "Dev", trait: "Builder", tone: "ink" },
  { id: "sana", name: "Sana", trait: "Cheerful", tone: "tomato" },
  { id: "kabir", name: "Kabir", trait: "Bold", tone: "paper" },
  { id: "isha", name: "Isha", trait: "Calm", tone: "ink" },
  { id: "nisha", name: "Nisha", trait: "Sharp", tone: "tomato" },
  { id: "farhan", name: "Farhan", trait: "Playful", tone: "paper" },
  { id: "ishaan", name: "Ishaan", trait: "Easygoing", tone: "ink" },
  { id: "riya", name: "Riya", trait: "Quick", tone: "tomato" },
] as const;

export type CompanionId = (typeof COMPANIONS)[number]["id"];
export const COMPANION_ID_LIST = COMPANIONS.map((c) => c.id) as [
  CompanionId,
  ...CompanionId[],
];

export const joiningRoleSchema = z.enum(["founder", "builder", "curious"]);
export type JoiningRole = z.infer<typeof joiningRoleSchema>;

export const pullUpAChairSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your college email address.")
    .email("Enter a valid email address."),
  role: joiningRoleSchema,
});

export type PullUpAChairInput = z.infer<typeof pullUpAChairSchema>;

export const pullUpAChairResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  email: z.string().email().optional(),
  role: joiningRoleSchema.optional(),
  mocked: z.boolean().optional(),
});

export type PullUpAChairResponse = z.infer<typeof pullUpAChairResponseSchema>;

export const signupAuthSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your email address.")
    .email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters."),
});
export type SignupAuthInput = z.infer<typeof signupAuthSchema>;

export const loginAuthSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your email address.")
    .email("Enter a valid email address."),
  password: z
    .string()
    .min(1, "Enter your password."),
});
export type LoginAuthInput = z.infer<typeof loginAuthSchema>;

export const onboardingRoleEnum = z.enum(["FOUNDER", "JOINER", "BOTH"]);
export type OnboardingRole = z.infer<typeof onboardingRoleEnum>;

export const PAST_WORK_LINK_TYPES = [
  "GitHub",
  "Behance",
  "Portfolio",
  "Figma",
  "Live Demo",
  "Other",
] as const;

export const pastWorkItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Enter a project title.")
    .max(100, "Title must be 100 characters or fewer."),
  url: z
    .string()
    .trim()
    .min(1, "Enter a project URL.")
    .max(300, "URL must be 300 characters or fewer.")
    .refine(
      (val) => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "URL must start with http:// or https://." },
    ),
  linkType: z.enum(PAST_WORK_LINK_TYPES).default("Portfolio"),
  description: z.string().trim().max(280).optional().default(""),
});

export type PastWorkItem = z.infer<typeof pastWorkItemSchema>;

export const onboardingProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Enter your full name.")
    .max(80, "Name must be 80 characters or fewer."),
  college: z
    .string()
    .trim()
    .refine((val) => COLLEGE_NAMES.includes(val), {
      message: "Select a college from the list.",
    }),
  city: z.string().trim().max(80).optional().default(""),
  branch: z.string().trim().max(100).optional().default(""),
  year: z.string().trim().max(40).optional().default(""),
  skills: z
    .array(z.string().trim().min(1).max(40))
    .min(1, "Add at least one skill.")
    .max(15, "Add up to 15 skills."),
  hoursPerWeek: z
    .union([
      z.literal(""),
      z.coerce
        .number()
        .int("Enter a whole number.")
        .min(1, "Must be at least 1 hour.")
        .max(80, "Must be 80 hours or fewer."),
    ])
    .optional(),
  currentGoal: z.string().trim().max(140).optional().default(""),
  bio: z.string().trim().max(280).optional().default(""),
  pastWork: z.array(pastWorkItemSchema).max(10).optional().default([]),
  startupName: z.string().trim().max(100).optional().default(""),
  stage: z
    .union([z.literal(""), z.enum(STARTUP_STAGES)])
    .optional()
    .default(""),
});

export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;

export const authProfileSchema = z.object({
  fullName: z.string().default(""),
  college: z.string().default(""),
  city: z.string().default(""),
  branch: z.string().default(""),
  year: z.string().default(""),
  bio: z.string().default(""),
  avatarUrl: z.string().default("/images/default.svg"),
  role: onboardingRoleEnum.nullable().default(null),
  skills: z.array(z.string()).default([]),
  hoursPerWeek: z.number().nullable().default(null),
  currentGoal: z.string().default(""),
  pastWork: z.array(pastWorkItemSchema).default([]),
  companion: z.enum(COMPANION_ID_LIST).nullable().default(null),
  companionPromptSeen: z.boolean().default(false),
  privacy: z
    .object({
      hideYear: z.boolean().default(false),
      hideBranch: z.boolean().default(false),
      allowIntroRequests: z.boolean().default(true),
    })
    .optional(),
  founderDetails: z
    .object({
      startupName: z.string().default(""),
      stage: z.string().default(""),
    })
    .optional(),
  joinerDetails: z
    .object({
      skills: z.array(z.string()).default([]),
      graduationYear: z.number().optional(),
    })
    .optional(),
});

export type AuthProfile = z.infer<typeof authProfileSchema>;

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  role: z.enum(["USER", "ADMIN"]),
  isEmailVerified: z.boolean(),
  profileImageUrl: z.string(),
  isOnboarded: z.boolean(),
  profile: authProfileSchema.nullable().optional(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export interface AuthApiResponse {
  success: boolean;
  message: string;
}

export interface AuthSessionResponse extends AuthApiResponse {
  isOnboarded?: boolean;
  nextStep?: string;
}

export interface AuthMeResponse {
  success: boolean;
  user?: AuthUser;
  message?: string;
}

// ─── People ──────────────────────────────────────────────────────────────────

export const PEOPLE_TABS = ["campus", "nearby", "city", "explore"] as const;
export const peopleTabSchema = z.enum(PEOPLE_TABS);
export type PeopleTab = z.infer<typeof peopleTabSchema>;

/** Matches the backend cap; the search box enforces it with maxLength. */
export const PEOPLE_SEARCH_MAX_LENGTH = 50;

export const fitReasonSchema = z.object({
  kind: z.enum(["shared", "complementary"]),
  skills: z.array(z.string()),
  text: z.string(),
  short: z.string(),
});
export type FitReason = z.infer<typeof fitReasonSchema>;

/** What the API returns about other people: public fields only. */
export const publicPersonSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  college: z.string(),
  city: z.string(),
  branch: z.string(),
  year: z.string(),
  bio: z.string(),
  hoursPerWeek: z.number().nullable(),
  currentGoal: z.string(),
  skills: z.array(z.string()),
  pastWork: z.array(pastWorkItemSchema),
  companion: z.enum(COMPANION_ID_LIST).nullable(),
  isFollowing: z.boolean(),
  isSaved: z.boolean(),
  fit: z.array(fitReasonSchema),
});
export type PublicPerson = z.infer<typeof publicPersonSchema>;

export const peopleListResponseSchema = z.object({
  success: z.literal(true),
  people: z.array(publicPersonSchema),
  nextCursor: z.string().nullable(),
});
export type PeopleListResponse = z.infer<typeof peopleListResponseSchema>;

// ─── Profile editing ─────────────────────────────────────────────────────────

/** /app/profile edit form: the onboarding fields plus the role. */
export const profileEditSchema = onboardingProfileSchema.extend({
  role: onboardingRoleEnum,
});
export type ProfileEditInput = z.infer<typeof profileEditSchema>;
