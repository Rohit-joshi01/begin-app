import { memo, useRef, type PointerEvent } from "react";
import { Link } from "react-router";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  type Variants,
} from "motion/react";
import { POINTER_SPRING, SPRINGS } from "~/components/motion/springs";
import { DOCK_ITEMS, DockIcon } from "./dock";
import type { DockId } from "./sections";

const MotionLink = motion.create(Link);

const iconVariants: Variants = {
  rest: { scale: 1, y: 0 },
  hover: { scale: 1.12, y: -1 },
  press: { scale: 0.88, y: 0 },
};

interface LiquidGlassDockProps {
  activeId: DockId | null;
  companionTo: string;
  companionLabel: string;
  companionSrc: string;
}

/**
 * Floating glass navigation pill. The active item widens into icon + label
 * while a single shared pill slides between items (one `layoutId`), so the
 * highlight travels instead of blinking out and back in.
 */
export const LiquidGlassDock = memo(function LiquidGlassDock({
  activeId,
  companionTo,
  companionLabel,
  companionSrc,
}: LiquidGlassDockProps) {
  // Pointer-following highlight. Motion values update the style directly,
  // so moving the pointer never re-renders React.
  const pointerX = useMotionValue(-999);
  const pointerY = useMotionValue(-999);
  const x = useSpring(pointerX, POINTER_SPRING);
  const y = useSpring(pointerY, POINTER_SPRING);
  const glow = useSpring(0, POINTER_SPRING);
  const highlight = useMotionTemplate`radial-gradient(140px circle at ${x}px ${y}px, rgba(255,255,255,0.16), rgba(255,255,255,0) 70%)`;
  const rectRef = useRef<DOMRect | null>(null);

  const trackPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    const rect = rectRef.current ?? e.currentTarget.getBoundingClientRect();
    rectRef.current = rect;
    pointerX.set(e.clientX - rect.left);
    pointerY.set(e.clientY - rect.top);
  };

  return (
    <nav
      aria-label="App navigation"
      className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-2.5 pointer-events-none"
    >
      <motion.div
        className="liquid-glass relative max-w-full rounded-full pointer-events-auto"
        whileHover={{ y: -2 }}
        transition={SPRINGS.dock}
        onPointerEnter={(e) => {
          if (e.pointerType === "touch") return;
          rectRef.current = e.currentTarget.getBoundingClientRect();
          // Start the highlight under the pointer rather than sweeping in.
          x.jump(e.clientX - rectRef.current.left);
          y.jump(e.clientY - rectRef.current.top);
          trackPointer(e);
          glow.set(1);
        }}
        onPointerMove={trackPointer}
        onPointerLeave={() => {
          rectRef.current = null;
          glow.set(0);
        }}
      >
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{ background: highlight, opacity: glow }}
        />

        <LayoutGroup id="app-dock">
          <motion.div
            layoutScroll
            className="dock-scroller relative flex items-center gap-0.5 sm:gap-1 p-1 sm:p-1.5 overflow-x-auto rounded-full"
          >
            {DOCK_ITEMS.map((item) => {
              const isActive = item.id === activeId;
              return (
                <MotionLink
                  key={item.id}
                  to={item.to}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  layout
                  transition={SPRINGS.dock}
                  initial={false}
                  animate="rest"
                  whileHover="hover"
                  whileTap="press"
                  style={{ borderRadius: 999 }}
                  className={[
                    "dock-item relative inline-flex h-9 shrink-0 items-center justify-center",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                    isActive
                      ? "gap-1.5 px-3 sm:gap-2 sm:px-3.5 text-ink"
                      : "w-8 sm:w-9 text-white/75 hover:text-white",
                  ].join(" ")}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="dock-active-pill"
                      aria-hidden="true"
                      className="dock-active-pill absolute inset-0"
                      style={{ borderRadius: 999 }}
                      transition={SPRINGS.dock}
                    />
                  ) : null}

                  <motion.span
                    layout="position"
                    variants={iconVariants}
                    transition={SPRINGS.press}
                    className="relative z-10 inline-flex"
                  >
                    <DockIcon id={item.id} />
                  </motion.span>

                  <AnimatePresence initial={false} mode="popLayout">
                    {isActive ? (
                      <motion.span
                        key="label"
                        layout="position"
                        initial={{ opacity: 0, x: -6, scale: 0.96 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{
                          opacity: 0,
                          x: -4,
                          scale: 0.96,
                          transition: { duration: 0.12, ease: "easeOut" },
                        }}
                        transition={SPRINGS.label}
                        className="relative z-10 whitespace-nowrap text-[13px] font-medium"
                      >
                        {item.label}
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </MotionLink>
              );
            })}

            <MotionLink
              to={companionTo}
              aria-label={companionLabel}
              layout="position"
              transition={SPRINGS.dock}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              className="dock-companion relative ml-0.5 inline-flex h-9 w-9 shrink-0 items-end justify-center overflow-hidden rounded-full bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <img
                src={companionSrc}
                alt=""
                aria-hidden="true"
                className="h-8 w-auto translate-y-0.5 object-contain"
              />
            </MotionLink>
          </motion.div>
        </LayoutGroup>
      </motion.div>
    </nav>
  );
});
