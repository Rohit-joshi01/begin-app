import { Router } from "express";
import { validate } from "../../middleware/validate.middleware.ts";
import { listPeopleQuerySchema } from "./people.validation.ts";
import {
  requireApiAuth,
  listPeopleApi,
  getPersonApi,
  followPersonApi,
  unfollowPersonApi,
  savePersonApi,
  unsavePersonApi,
} from "./people.controller.ts";

const router = Router();

router.use(requireApiAuth);

// GET /api/people?tab=campus|nearby|city|explore&q=&cursor=
router.get("/", validate({ query: listPeopleQuerySchema }), listPeopleApi);
router.get("/:id", getPersonApi);

// Idempotent: PUT sets, DELETE clears. Private to the person doing it.
router.put("/:id/follow", followPersonApi);
router.delete("/:id/follow", unfollowPersonApi);
router.put("/:id/save", savePersonApi);
router.delete("/:id/save", unsavePersonApi);

export default router;
