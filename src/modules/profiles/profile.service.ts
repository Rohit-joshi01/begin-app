import profileRepository, { type ProfileChanges } from "./profile.repository.ts";
import { generateId } from "../../shared/utils/id.utils.ts";
import { NotFoundError, BadRequestError } from "../../shared/errors/index.ts";
import type { IProfile, IPrivacySettings, PastWorkLinkType } from "../../shared/types/database.types.ts";
import type { PastWorkInput } from "./profile.validation.ts";

/**
 * Profile service managing builder profile data, past work portfolios,
 * privacy controls, and badge awards.
 */

const VALID_AVAILABILITY = [
  "Open to join",
  "Looking for co-founder",
  "Just exploring",
];

const VALID_LINK_TYPES = [
  "GitHub",
  "Behance",
  "Portfolio",
  "Figma",
  "Live Demo",
  "Other",
];

function sanitizeStringList(input: any): string[] {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(input)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function getProfileByUserId(userId: string): Promise<IProfile> {
  const profile = await profileRepository.refresh(userId, true);
  return profile || profileRepository.findOrCreate({ userId }, true);
}

export async function getPublicProfileById(
  identifier: string,
  requesterUserId: string | null = null
): Promise<any> {
  let profile: any = null;

  if (identifier && identifier.match(/^[0-9a-fA-F]{24}$/)) {
    profile = await profileRepository.findById(identifier, true);
    if (!profile) {
      profile = await profileRepository.findByUserId(identifier, true);
    }
  }

  if (!profile) {
    return null;
  }

  const isOwner =
    requesterUserId &&
    profile.userId?._id === requesterUserId;

  const profileObject: any = { ...profile };

  if (!isOwner) {
    if (profileObject.privacy?.hideYear) {
      delete profileObject.year;
    }
    if (profileObject.privacy?.hideBranch) {
      delete profileObject.branch;
    }
  }

  profileObject.canSendIntro = Boolean(profileObject.privacy?.allowIntroRequests);
  profileObject.isOwner = Boolean(isOwner);

  return profileObject;
}

export async function updateProfile(userId: string, updateData: any): Promise<IProfile> {
  const profile = await profileRepository.findByUserId(userId);
  if (!profile) {
    throw new NotFoundError("Profile not found.");
  }

  const changes: ProfileChanges = {};
  const fields = [
    "fullName",
    "college",
    "city",
    "year",
    "branch",
    "bio",
    "avatarUrl",
    "role",
    "weeklyHoursAvailable",
    "hoursPerWeek",
    "currentGoal",
    "isOnboarded",
  ] as const;

  fields.forEach((field) => {
    if (updateData[field] !== undefined) {
      changes[field] = typeof updateData[field] === "string" ? updateData[field].trim() : updateData[field];
    }
  });

  if (updateData.availabilityStatus) {
    if (VALID_AVAILABILITY.includes(updateData.availabilityStatus)) {
      changes.availabilityStatus = updateData.availabilityStatus;
    } else {
      throw new BadRequestError("Invalid availability status value.");
    }
  }

  if (updateData.skills !== undefined) {
    changes.skills = sanitizeStringList(updateData.skills);
    changes.joinerDetails = { ...profile.joinerDetails, skills: changes.skills };
  }

  if (updateData.interests !== undefined) {
    changes.interests = sanitizeStringList(updateData.interests);
  }

  if (updateData.lookingFor !== undefined) {
    changes.lookingFor = sanitizeStringList(updateData.lookingFor);
  }

  if (updateData.pastWork !== undefined) {
    const createdAt = new Date().toISOString();
    changes.pastWork = updateData.pastWork.map((work: PastWorkInput) => ({ ...work, _id: generateId(), createdAt }));
  }

  if (updateData.socialLinks) {
    changes.socialLinks = {
      linkedin: (updateData.socialLinks.linkedin || profile.socialLinks?.linkedin || "").trim(),
      github: (updateData.socialLinks.github || profile.socialLinks?.github || "").trim(),
      twitter: (updateData.socialLinks.twitter || profile.socialLinks?.twitter || "").trim(),
      portfolio: (updateData.socialLinks.portfolio || profile.socialLinks?.portfolio || "").trim(),
    };
  }

  if (updateData.founderDetails) {
    changes.founderDetails = {
      startupName: (updateData.founderDetails.startupName || profile.founderDetails?.startupName || "").trim(),
      stage: (updateData.founderDetails.stage || profile.founderDetails?.stage || "").trim(),
    };
  }

  // The edit form sends these two on their own, and empty text clears them
  if (updateData.startupName !== undefined || updateData.stage !== undefined) {
    changes.founderDetails = {
      startupName: updateData.startupName ?? profile.founderDetails.startupName,
      stage: updateData.stage ?? profile.founderDetails.stage,
    };
  }

  if (updateData.privacy) {
    changes.privacy = {
      hideYear:
        updateData.privacy.hideYear !== undefined
          ? Boolean(updateData.privacy.hideYear)
          : profile.privacy?.hideYear,
      hideBranch:
        updateData.privacy.hideBranch !== undefined
          ? Boolean(updateData.privacy.hideBranch)
          : profile.privacy?.hideBranch,
      allowIntroRequests:
        updateData.privacy.allowIntroRequests !== undefined
          ? Boolean(updateData.privacy.allowIntroRequests)
          : profile.privacy?.allowIntroRequests,
    };
  }

  return (await profileRepository.updateByUserId(userId, changes)) as IProfile;
}

export async function addPastWork(
  userId: string,
  { title, url, linkType, description }: { title: string; url: string; linkType?: string; description?: string }
): Promise<IProfile> {
  if (!title || !title.trim()) {
    throw new BadRequestError("Project title is required.");
  }
  if (!url || !url.trim()) {
    throw new BadRequestError("Project URL is required.");
  }

  const selectedLinkType =
    linkType && VALID_LINK_TYPES.includes(linkType) ? (linkType as PastWorkLinkType) : "Portfolio";

  const profile = await profileRepository.addPastWork(userId, {
    _id: generateId(),
    title: title.trim(),
    url: url.trim(),
    linkType: selectedLinkType,
    description: (description || "").trim(),
    createdAt: new Date().toISOString(),
  });
  if (!profile) {
    throw new NotFoundError("Profile not found.");
  }
  return profile;
}

export async function updateAvatar(userId: string, avatarUrl: string): Promise<IProfile> {
  const profile = await profileRepository.updateByUserId(userId, { avatarUrl });
  if (!profile) {
    throw new NotFoundError("Profile not found.");
  }
  return profile;
}

export async function deletePastWork(userId: string, pastWorkId: string): Promise<IProfile> {
  const profile = await profileRepository.removePastWork(userId, pastWorkId);
  if (!profile) {
    throw new NotFoundError("Profile not found.");
  }
  return profile;
}

export const removePastWork = deletePastWork;

export async function updatePrivacySettings(
  userId: string,
  privacyUpdates: any
): Promise<IPrivacySettings> {
  const profile = await profileRepository.findByUserId(userId);
  if (!profile) {
    throw new NotFoundError("Profile not found.");
  }

  const privacy: IPrivacySettings = {
    hideYear:
      privacyUpdates.hideYear !== undefined
        ? Boolean(privacyUpdates.hideYear)
        : profile.privacy?.hideYear,
    hideBranch:
      privacyUpdates.hideBranch !== undefined
        ? Boolean(privacyUpdates.hideBranch)
        : profile.privacy?.hideBranch,
    allowIntroRequests:
      privacyUpdates.allowIntroRequests !== undefined
        ? Boolean(privacyUpdates.allowIntroRequests)
        : profile.privacy?.allowIntroRequests,
  };

  await profileRepository.updateByUserId(userId, { privacy });
  return privacy;
}
