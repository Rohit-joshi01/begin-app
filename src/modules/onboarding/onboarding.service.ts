import profileRepository, { type ProfileChanges } from "../profiles/profile.repository.ts";
import { generateId } from "../../shared/utils/id.utils.ts";
import { NotFoundError } from "../../shared/errors/index.ts";
import type { CompanionId, IProfile, ProfileRole } from "../../shared/types/database.types.ts";
import type { ProfileSetupPayload } from "./onboarding.validation.ts";

/**
 * Onboarding service handling student role selection, initial builder profile setup,
 * and companion selection.
 */

export interface OnboardingStateResult {
  profile: IProfile | null;
  isOnboarded: boolean;
  role: ProfileRole;
}

/** Accepts a list or comma-separated text. */
const toList = (input: string[] | string): string[] =>
  (Array.isArray(input) ? input : input.split(",")).map((s) => s.trim()).filter(Boolean);

export const getOnboardingState = async (userId: string): Promise<OnboardingStateResult> => {
  const profile = await profileRepository.findByUserId(userId);
  return {
    profile,
    isOnboarded: Boolean(profile?.isOnboarded),
    role: profile?.role || null,
  };
};

export const saveRole = async (userId: string, role: ProfileRole): Promise<{ profile: IProfile; nextStep: string }> => {
  const profile = await profileRepository.upsertByUserId(userId, { role });

  return {
    profile,
    nextStep: "/onboarding/profile",
  };
};

export const completeProfileSetup = async (
  userId: string,
  data: ProfileSetupPayload
): Promise<{ profile: IProfile; nextStep: string }> => {
  const profile = await profileRepository.findByUserId(userId);
  if (!profile) {
    throw new NotFoundError("Profile not found.");
  }

  const changes: ProfileChanges = {
    fullName: data.fullName,
    college: data.college,
    isOnboarded: true,
    city: data.city,
    bio: data.bio,
    year: data.year,
    branch: data.branch,
    hoursPerWeek: data.hoursPerWeek,
    currentGoal: data.currentGoal,
  };

  if (data.pastWork !== undefined) {
    const createdAt = new Date().toISOString();
    changes.pastWork = data.pastWork.map((work) => ({ ...work, _id: generateId(), createdAt }));
  }

  if (data.startupName !== undefined || data.stage) {
    changes.founderDetails = {
      startupName: data.startupName ?? profile.founderDetails.startupName,
      stage: data.stage || profile.founderDetails.stage,
    };
  }

  if (data.skills !== undefined) {
    const parsedSkills = toList(data.skills);
    changes.skills = parsedSkills;
    changes.joinerDetails = { ...profile.joinerDetails, skills: parsedSkills };
  }

  if (data.interests !== undefined) changes.interests = toList(data.interests);
  if (data.lookingFor !== undefined) changes.lookingFor = toList(data.lookingFor);

  // Fields that are undefined were not sent, and stay as they are
  const saved = (await profileRepository.updateByUserId(userId, changes)) as IProfile;

  return {
    profile: saved,
    nextStep: "/",
  };
};

export const saveCompanion = async (
  userId: string,
  companion: CompanionId | null
): Promise<{ companion: CompanionId | null; companionPromptSeen: boolean; nextStep: string }> => {
  const saved = await profileRepository.updateByUserId(userId, { companion, companionPromptSeen: true });
  if (!saved) {
    throw new NotFoundError("Profile not found.");
  }

  return {
    companion: saved.companion,
    companionPromptSeen: saved.companionPromptSeen,
    nextStep: "/",
  };
};
