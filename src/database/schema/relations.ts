import { relations } from "drizzle-orm";
import { profiles } from "./profiles.ts";
import { startupMembers, startups } from "./startups.ts";
import { users } from "./users.ts";

/**
 * How the tables join, so repositories can load related rows in one query
 * with `with: { ... }`. This only affects the code, not the database.
 */

export const profilesRelations = relations(profiles, ({ one, many }) => ({
  account: one(users, { fields: [profiles.userId], references: [users._id] }),
  memberships: many(startupMembers),
}));

export const startupsRelations = relations(startups, ({ one, many }) => ({
  owner: one(users, { fields: [startups.ownerId], references: [users._id] }),
  members: many(startupMembers),
}));

export const startupMembersRelations = relations(startupMembers, ({ one }) => ({
  startup: one(startups, { fields: [startupMembers.startupId], references: [startups._id] }),
  user: one(users, { fields: [startupMembers.userId], references: [users._id] }),
  profile: one(profiles, { fields: [startupMembers.userId], references: [profiles.userId] }),
}));
