import { useContext, useState, type ReactNode } from "react";
import {
  UNSAFE_DataRouterStateContext as DataRouterStateContext,
  UNSAFE_LocationContext as LocationContext,
  useLocation,
  useOutlet,
} from "react-router";
import { AnimatePresence, motion, useIsPresent, type Variants } from "motion/react";
import { SPRINGS } from "~/components/motion/springs";
import { useReducedMotion } from "~/components/motion/useReducedMotion";
import { sectionKey, slideDirection } from "./sections";

const SLIDE_DISTANCE = 36;

/** Slide direction from the dock, or null for reduced motion (fade only). */
type Motion = -1 | 0 | 1 | null;

const variants: Variants = {
  enter: (motion: Motion) => ({
    opacity: 0,
    x: motion ? motion * SLIDE_DISTANCE : 0,
    y: motion === 0 ? 8 : 0,
  }),
  center: { opacity: 1, x: 0, y: 0, transition: SPRINGS.section },
  exit: (motion: Motion) => ({
    opacity: 0,
    x: motion ? motion * -SLIDE_DISTANCE * 0.6 : 0,
    transition: SPRINGS.sectionExit,
  }),
};

/**
 * While a section animates out, React Router has already moved on: its loader
 * data is gone and the location is the new one, so the outgoing page would
 * re-render with missing data (and crash). This hands the outgoing page the
 * router state and location from its last moment on screen, so it leaves
 * exactly as it looked. The incoming page always gets the live values.
 */
function FreezeWhenExiting({ children }: { children: ReactNode }) {
  const isPresent = useIsPresent();
  const routerState = useContext(DataRouterStateContext);
  const location = useContext(LocationContext);
  const [snapshot, setSnapshot] = useState({ routerState, location });

  // Keep the snapshot current while on screen (adjust-state-during-render,
  // so the frozen values are exactly those of the last visible render).
  if (isPresent && (snapshot.routerState !== routerState || snapshot.location !== location)) {
    setSnapshot({ routerState, location });
  }

  const frozen = isPresent ? { routerState, location } : snapshot;
  return (
    <DataRouterStateContext.Provider value={frozen.routerState}>
      <LocationContext.Provider value={frozen.location}>{children}</LocationContext.Provider>
    </DataRouterStateContext.Provider>
  );
}

/**
 * Renders the matched child route and slides it horizontally when the
 * top-level section changes, in the direction of the dock. Navigation inside
 * a section (People list -> a person) keeps the same element, so its state
 * and scroll position are untouched. Only the content moves; the top bar and
 * dock stay put.
 */
export function SectionTransition({ context }: { context?: unknown }) {
  const location = useLocation();
  const outlet = useOutlet(context);
  const key = sectionKey(location.pathname);
  const reduceMotion = useReducedMotion();

  // Remember the previous section during render (no effect needed) so the
  // slide direction is known before the new content first paints.
  const [current, setCurrent] = useState<{ key: string; direction: -1 | 0 | 1 }>({ key, direction: 0 });
  if (current.key !== key) {
    setCurrent({ key, direction: slideDirection(current.key, key) });
  }
  const direction =
    current.key === key ? current.direction : slideDirection(current.key, key);
  const motionCustom: Motion = reduceMotion ? null : direction;

  return (
    <div className="relative overflow-x-clip">
      <AnimatePresence initial={false} mode="popLayout" custom={motionCustom}>
        <motion.div
          key={key}
          custom={motionCustom}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          <FreezeWhenExiting>{outlet}</FreezeWhenExiting>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
