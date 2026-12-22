import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import config from "../config/env.ts";
import authRepository from "../modules/auth/auth.repository.ts";
import profileRepository from "../modules/profiles/profile.repository.ts";

/**
 * Authentication and authorization middleware suite.
 * Extracts JWT sessions, populates user context, and enforces access guards.
 */

export const attachUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  res.locals.user = null;

  const token = req.cookies?.token;
  if (!token) return next();

  let decoded: any;
  try {
    decoded = jwt.verify(token, config.jwt.secret);
  } catch {
    // Invalid or expired token, so the visitor is simply not logged in
    return next();
  }

  // Attach profile data if it exists. A database problem is passed on as an
  // error, because the user is still logged in.
  try {
    const profile = await profileRepository.findByUserId(decoded.userId);

    // The account is gone, for example because the app now uses another database
    if (!profile && !(await authRepository.findById(decoded.userId))) {
      res.clearCookie("token");
      return next();
    }

    req.user = decoded;
    res.locals.user = {
      ...decoded,
      profile,
      isOnboarded: profile?.isOnboarded || false,
    };
  } catch (error) {
    return next(error);
  }

  next();
};

// Hard guard: user must be authenticated
export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    return res.redirect("/auth/login");
  }
  next();
};

// Onboarding guard: redirect un-onboarded users to setup screens
export const requireOnboarded = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user && res.locals.user && !res.locals.user.isOnboarded) {
    return res.redirect("/onboarding/role");
  }
  next();
};
