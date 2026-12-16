import type { SpringOptions, Transition } from "motion/react";

/**
 * Shared spring presets so every surface in the app moves with the same
 * physics. `visualDuration` is the time the motion takes to *look* finished;
 * `bounce` 0 means critically damped (no overshoot).
 */
export const SPRINGS = {
  /** Dock: active pill slide and item expand/contract. */
  dock: { type: "spring", visualDuration: 0.45, bounce: 0.16 },
  /** Dock: label fade/slide as an item expands. */
  label: { type: "spring", visualDuration: 0.32, bounce: 0.08 },
  /** Hover and press feedback on small targets. */
  press: { type: "spring", visualDuration: 0.24, bounce: 0.3 },
  /** Incoming section content. */
  section: { type: "spring", visualDuration: 0.42, bounce: 0 },
  /** Outgoing section content leaves a little faster than the next arrives. */
  sectionExit: { type: "spring", visualDuration: 0.26, bounce: 0 },
} satisfies Record<string, Transition>;

/** Smoothing for pointer-driven values such as the glass highlight. */
export const POINTER_SPRING: SpringOptions = { stiffness: 320, damping: 32, mass: 0.6 };
