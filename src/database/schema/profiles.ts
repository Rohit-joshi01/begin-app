import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  AvailabilityStatus,
  CompanionId,
  IFounderDetails,
  IJoinerDetails,
  IPastWork,
  IPrivacySettings,
  ISocialLinks,
  ProfileRole,
} from "../../shared/types/database.types.ts";
import { primaryId, timestamps, type JsonItem } from "./columns.ts";
import { users } from "./users.ts";

/**
 * Builder profiles, one per account.
 *
 * linkedStartups is not stored here: it comes from startup_members, so a
 * startup's name and stage can never be out of date on a profile.
 */
export const profiles = sqliteTable(
  "profiles",
  {
    ...primaryId,
    userId: text("user_id")
      .notNull()
      .references(() => users._id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull().default(""),
    college: text("college").notNull().default(""),
    city: text("city").notNull().default(""),
    year: text("year").notNull().default(""),
    branch: text("branch").notNull().default(""),
    bio: text("bio").notNull().default(""),
    avatarUrl: text("avatar_url").notNull().default("/images/default.svg"),
    role: text("role").$type<NonNullable<ProfileRole>>(),
    skills: text("skills", { mode: "json" }).$type<string[]>().notNull().default([]),
    interests: text("interests", { mode: "json" }).$type<string[]>().notNull().default([]),
    lookingFor: text("looking_for", { mode: "json" }).$type<string[]>().notNull().default([]),
    pastWork: text("past_work", { mode: "json" }).$type<JsonItem<IPastWork>[]>().notNull().default([]),
    availabilityStatus: text("availability_status")
      .$type<AvailabilityStatus>()
      .notNull()
      .default("Just exploring"),
    weeklyHoursAvailable: integer("weekly_hours_available").notNull().default(0),
    hoursPerWeek: integer("hours_per_week"),
    currentGoal: text("current_goal").notNull().default(""),
    companion: text("companion").$type<CompanionId>(),
    companionPromptSeen: integer("companion_prompt_seen", { mode: "boolean" }).notNull().default(false),
    isBuilder: integer("is_builder", { mode: "boolean" }).notNull().default(false),
    builderBadgeAwardedAt: integer("builder_badge_awarded_at", { mode: "timestamp_ms" }),
    profileCompletionPercentage: integer("profile_completion_percentage").notNull().default(0),
    socialLinks: text("social_links", { mode: "json" })
      .$type<ISocialLinks>()
      .notNull()
      .default({ linkedin: "", github: "", twitter: "", portfolio: "" }),
    privacy: text("privacy", { mode: "json" })
      .$type<IPrivacySettings>()
      .notNull()
      .default({ hideYear: false, hideBranch: false, allowIntroRequests: true }),
    reputationCount: integer("reputation_count").notNull().default(0),
    weeklyStreak: integer("weekly_streak").notNull().default(0),
    founderDetails: text("founder_details", { mode: "json" })
      .$type<IFounderDetails>()
      .notNull()
      .default({ startupName: "", stage: "" }),
    joinerDetails: text("joiner_details", { mode: "json" })
      .$type<IJoinerDetails>()
      .notNull()
      .default({ skills: [] }),
    isOnboarded: integer("is_onboarded", { mode: "boolean" }).notNull().default(false),

    // Lowercase copies used only to filter the People page. The profile
    // repository fills them in on every save.
    cityKey: text("city_key").notNull().default(""),
    skillKeys: text("skill_keys", { mode: "json" }).$type<string[]>().notNull().default([]),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("uq_profiles_user_id").on(table.userId),
    index("idx_profiles_college").on(table.college),
    index("idx_profiles_city_key").on(table.cityKey),
  ]
);

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
