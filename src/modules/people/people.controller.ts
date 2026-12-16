import type { NextFunction, Request, Response } from "express";
import * as peopleService from "./people.service.ts";
import type { ListPeopleQuery } from "./people.validation.ts";

/** API-only auth guard: JSON 401 instead of the page redirect requireAuth does. */
export function requireApiAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, message: "Please log in." });
  }
  next();
}

export async function listPeopleApi(req: Request, res: Response) {
  const viewer = await peopleService.getViewer(req.user.userId);
  const { people, nextCursor } = await peopleService.listPeople(viewer, req.query as unknown as ListPeopleQuery);
  return res.status(200).json({ success: true, people, nextCursor });
}

export async function getPersonApi(req: Request, res: Response) {
  const viewer = await peopleService.getViewer(req.user.userId);
  const person = await peopleService.getPerson(viewer, String(req.params.id));
  return res.status(200).json({ success: true, person });
}

function relationHandler(relation: peopleService.Relation, on: boolean) {
  const key = relation === "follow" ? "following" : "saved";
  return async (req: Request, res: Response) => {
    const viewer = await peopleService.getViewer(req.user.userId);
    const value = await peopleService.setRelation(viewer, String(req.params.id), relation, on);
    return res.status(200).json({ success: true, [key]: value });
  };
}

export const followPersonApi = relationHandler("follow", true);
export const unfollowPersonApi = relationHandler("follow", false);
export const savePersonApi = relationHandler("save", true);
export const unsavePersonApi = relationHandler("save", false);
