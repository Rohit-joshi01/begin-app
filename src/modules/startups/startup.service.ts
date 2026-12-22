import { and, eq, or } from "drizzle-orm";
import { startups } from "../../database/schema/index.ts";
import { contains, hasItem, someItemContains } from "../../database/sql-helpers.ts";
import startupRepository, { type StartupChanges } from "./startup.repository.ts";
import profileRepository from "../profiles/profile.repository.ts";
import authRepository from "../auth/auth.repository.ts";
import { generateId } from "../../shared/utils/id.utils.ts";
import {
  NotFoundError,
  ForbiddenError,
  BadRequestError,
} from "../../shared/errors/index.ts";
import type { IStartup, StartupStage, StartupVisibility } from "../../shared/types/database.types.ts";

/**
 * Service managing startup entity operations, stealth visibility enforcement,
 * team member invitations, milestone timelines, and ownership transfers.
 */

const VALID_STAGES = ["Idea", "Building MVP", "Launched", "Has users"];
const VALID_VISIBILITIES = ["PUBLIC", "STEALTH"];
const VALID_ROLE_TYPES = ["co-founder", "teammate", "short-term collaboration"];

function sanitizeTags(tags: any): string[] {
  if (!tags) return [];
  if (Array.isArray(tags)) {
    return tags.map((t) => String(t).trim()).filter(Boolean);
  }
  return String(tags)
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export async function createStartup(ownerId: string, data: any): Promise<IStartup> {
  const { name, pitch, problem, solution, industryTags, stage, links, visibility } = data;

  if (!name || !name.trim()) {
    throw new BadRequestError("Startup name is required.");
  }

  const trimmedPitch = (pitch || "").trim();
  if (!trimmedPitch) {
    throw new BadRequestError("One-line pitch is required.");
  }
  if (trimmedPitch.length > 200) {
    throw new BadRequestError("Pitch cannot exceed 200 characters.");
  }

  const selectedStage = VALID_STAGES.includes(stage) ? (stage as StartupStage) : "Idea";
  const selectedVisibility = VALID_VISIBILITIES.includes(visibility) ? (visibility as StartupVisibility) : "PUBLIC";

  const startup = await startupRepository.create({
    name: name.trim(),
    pitch: trimmedPitch,
    problem: (problem || "").trim(),
    solution: (solution || "").trim(),
    industryTags: sanitizeTags(industryTags),
    stage: selectedStage,
    visibility: selectedVisibility,
    ownerId,
    links: {
      website: (links?.website || "").trim(),
      demo: (links?.demo || "").trim(),
      github: (links?.github || "").trim(),
      pitchDeck: (links?.pitchDeck || "").trim(),
    },
  });

  // Having a startup counts towards the completion score and builder badge
  await profileRepository.refresh(ownerId);

  return startup;
}

export async function getStartupById(startupId: string, requesterUserId: string | null = null): Promise<any> {
  const startup = await startupRepository.findById(startupId, true);

  if (!startup || startup.isArchived) {
    return null;
  }

  const isOwner = (startup.ownerId as any)._id === requesterUserId;
  const isMember = isOwner || startup.teamMembers.some((m: any) => m.userId._id === requesterUserId);

  const startupObject: any = { ...startup };

  if (startupObject.visibility === "STEALTH" && !isOwner && !isMember) {
    delete startupObject.problem;
    delete startupObject.solution;
    if (startupObject.links) {
      delete startupObject.links.pitchDeck;
      delete startupObject.links.demo;
    }
    startupObject.isStealthMasked = true;
  }

  startupObject.isOwner = isOwner;
  startupObject.isMember = isMember;

  return startupObject;
}

export async function listStartups(queryParams: any = {}, requesterUserId: string | null = null): Promise<any[]> {
  const stage = VALID_STAGES.includes(queryParams.stage) ? (queryParams.stage as StartupStage) : null;
  const industry = queryParams.industry?.trim();
  const search = queryParams.search?.trim();

  const found = await startupRepository.findMany(
    and(
      eq(startups.isArchived, false),
      stage ? eq(startups.stage, stage) : undefined,
      industry ? hasItem(startups.industryTags, industry) : undefined,
      search
        ? or(
            contains(startups.name, search),
            contains(startups.pitch, search),
            someItemContains(startups.industryTags, search)
          )
        : undefined
    )
  );

  return found.map((s: any) => {
    const isOwner = s.ownerId._id === requesterUserId;
    const isMember = isOwner || s.teamMembers.some((m: any) => m.userId === requesterUserId);

    const sObj = { ...s };

    if (sObj.visibility === "STEALTH" && !isOwner && !isMember) {
      delete sObj.problem;
      delete sObj.solution;
      if (sObj.links) {
        delete sObj.links.pitchDeck;
        delete sObj.links.demo;
      }
      sObj.isStealthMasked = true;
    }

    sObj.isOwner = isOwner;
    sObj.isMember = isMember;
    return sObj;
  });
}

export async function updateStartup(startupId: string, userId: string, updateData: any): Promise<IStartup> {
  const startup = await startupRepository.findById(startupId);
  if (!startup || startup.isArchived) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== userId) {
    throw new ForbiddenError("Only the venture owner can modify startup information.");
  }

  const changes: StartupChanges = {};
  const editableFields = ["name", "pitch", "problem", "solution", "visibility"] as const;
  editableFields.forEach((field) => {
    if (updateData[field] !== undefined) {
      changes[field] = typeof updateData[field] === "string" ? updateData[field].trim() : updateData[field];
    }
  });

  if (updateData.stage && VALID_STAGES.includes(updateData.stage)) {
    changes.stage = updateData.stage;
  }

  if (updateData.industryTags !== undefined) {
    changes.industryTags = sanitizeTags(updateData.industryTags);
  }

  if (updateData.links) {
    changes.links = {
      website: (updateData.links.website || startup.links?.website || "").trim(),
      demo: (updateData.links.demo || startup.links?.demo || "").trim(),
      github: (updateData.links.github || startup.links?.github || "").trim(),
      pitchDeck: (updateData.links.pitchDeck || startup.links?.pitchDeck || "").trim(),
    };
  }

  return startupRepository.updateById(startupId, changes);
}

export async function inviteTeamMember(
  startupId: string,
  ownerId: string,
  { email, role }: { email: string; role?: string }
): Promise<IStartup> {
  if (!email || !email.trim()) {
    throw new BadRequestError("Recipient email address is required.");
  }

  const normalizedEmail = email.toLowerCase().trim();
  const startup = await startupRepository.findById(startupId);

  if (!startup || startup.isArchived) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== ownerId) {
    throw new ForbiddenError("Only the startup founder can invite team members.");
  }

  const existingInvite = startup.invitations.find(
    (inv: any) => inv.email.toLowerCase() === normalizedEmail && inv.status === "PENDING"
  );
  if (existingInvite) {
    throw new BadRequestError("An invitation is already pending for this email address.");
  }

  const memberRole = (role || "Team Member").trim();
  const registeredUser = await authRepository.findByEmail(normalizedEmail);

  if (registeredUser && startup.teamMembers.some((m) => m.userId === registeredUser._id)) {
    throw new BadRequestError("This user is already a member of the venture.");
  }

  const saved = await startupRepository.addInvitation(
    startupId,
    {
      _id: generateId(),
      email: normalizedEmail,
      role: memberRole,
      status: registeredUser ? "ACCEPTED" : "PENDING",
      invitedAt: new Date().toISOString(),
    },
    registeredUser?._id
  );
  if (registeredUser) await profileRepository.refresh(registeredUser._id);

  return saved;
}

export async function removeTeamMember(
  startupId: string,
  ownerId: string,
  memberUserId: string
): Promise<IStartup> {
  const startup = await startupRepository.findById(startupId);
  if (!startup || startup.isArchived) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== ownerId) {
    throw new ForbiddenError("Only the startup owner can remove team members.");
  }

  if (memberUserId === startup.ownerId) {
    throw new BadRequestError("The founder cannot be removed as a team member.");
  }

  const saved = await startupRepository.removeMember(startupId, memberUserId);
  await profileRepository.refresh(memberUserId);

  return saved;
}

export async function addOpenRole(startupId: string, ownerId: string, roleData: any): Promise<IStartup> {
  const { title, skillsNeeded, commitmentHours, roleType, equityOrCreditNote } = roleData;

  if (!title || !title.trim()) {
    throw new BadRequestError("Role title is required.");
  }

  const startup = await startupRepository.findById(startupId);
  if (!startup || startup.isArchived) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== ownerId) {
    throw new ForbiddenError("Only the startup founder can post open roles.");
  }

  const selectedRoleType = VALID_ROLE_TYPES.includes(roleType) ? roleType : "teammate";

  return startupRepository.addOpenRole(startupId, {
    _id: generateId(),
    title: title.trim(),
    skillsNeeded: sanitizeTags(skillsNeeded),
    commitmentHours: Math.max(0, parseInt(commitmentHours, 10) || 0),
    roleType: selectedRoleType,
    equityOrCreditNote: (equityOrCreditNote || "").trim(),
    status: "OPEN",
    createdAt: new Date().toISOString(),
  });
}

export async function deleteOpenRole(startupId: string, ownerId: string, roleId: string): Promise<IStartup> {
  const startup = await startupRepository.findById(startupId);
  if (!startup || startup.isArchived) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== ownerId) {
    throw new ForbiddenError("Only the founder can manage open roles.");
  }

  return startupRepository.removeOpenRole(startupId, roleId);
}

export async function addMilestone(startupId: string, ownerId: string, milestoneData: any): Promise<IStartup> {
  const { title, milestoneType, description, completedDate } = milestoneData;

  if (!title || !title.trim()) {
    throw new BadRequestError("Milestone title is required.");
  }

  const startup = await startupRepository.findById(startupId);
  if (!startup || startup.isArchived) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== ownerId) {
    throw new ForbiddenError("Only the startup founder can record venture milestones.");
  }

  return startupRepository.addMilestone(startupId, {
    _id: generateId(),
    title: title.trim(),
    milestoneType: milestoneType || "Custom update",
    description: (description || "").trim(),
    completedDate: (completedDate ? new Date(completedDate) : new Date()).toISOString(),
    createdAt: new Date().toISOString(),
  });
}

export async function transferOwnership(
  startupId: string,
  currentOwnerId: string,
  newOwnerIdentifier: string
): Promise<IStartup> {
  if (!newOwnerIdentifier || !newOwnerIdentifier.trim()) {
    throw new BadRequestError("New owner email or ID is required.");
  }

  const startup = await startupRepository.findById(startupId);
  if (!startup || startup.isArchived) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== currentOwnerId) {
    throw new ForbiddenError("Only the current founder can transfer venture ownership.");
  }

  const identifier = newOwnerIdentifier.trim();
  const targetAuth = identifier.includes("@")
    ? await authRepository.findByEmail(identifier)
    : await authRepository.findById(identifier);
  if (!targetAuth) {
    throw new NotFoundError("The specified user does not have an active account.");
  }

  const saved = await startupRepository.transferTo(startupId, targetAuth._id);
  await profileRepository.refresh(targetAuth._id);

  return saved;
}

export async function archiveStartup(startupId: string, ownerId: string): Promise<IStartup> {
  const startup = await startupRepository.findById(startupId);
  if (!startup) {
    throw new NotFoundError("Startup not found.");
  }

  if (startup.ownerId !== ownerId) {
    throw new ForbiddenError("Only the startup owner can archive this venture.");
  }

  return startupRepository.updateById(startupId, { isArchived: true, archivedAt: new Date() });
}
