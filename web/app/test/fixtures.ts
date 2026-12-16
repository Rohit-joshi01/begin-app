import type { AuthProfile, AuthUser } from "@shared";

export function makeProfile(overrides: Partial<AuthProfile> = {}): AuthProfile {
  return {
    fullName: "Asha Rao",
    college: "",
    city: "",
    branch: "",
    year: "",
    bio: "",
    avatarUrl: "/images/default.svg",
    role: "FOUNDER",
    skills: [],
    hoursPerWeek: null,
    currentGoal: "",
    pastWork: [],
    companion: null,
    companionPromptSeen: true,
    ...overrides,
  };
}

export function makeUser(
  overrides: Partial<AuthUser> = {},
  profile: Partial<AuthProfile> | null = {},
): AuthUser {
  return {
    id: "665f1c2e8a1b2c3d4e5f6a7b",
    email: "asha@example.com",
    role: "USER",
    isEmailVerified: true,
    profileImageUrl: "/images/default.svg",
    isOnboarded: true,
    profile: profile === null ? null : makeProfile(profile),
    ...overrides,
  };
}
