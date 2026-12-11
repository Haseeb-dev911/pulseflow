import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validateBody } from "../../middleware/validate.js";
import { updateMeController } from "./user.controller.js";
import { updateMeSchema } from "./user.validation.js";

export const usersRouter = Router();

usersRouter.patch(
  "/me",
  authenticate,
  validateBody(updateMeSchema),
  updateMeController
);
