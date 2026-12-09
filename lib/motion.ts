/* Shared motion tokens. Everything stays in the 100–200ms band the design system
   already uses, so the panel feels quick rather than "animated". */

/** Expo-out: fast start, long settle — the curve animate-ui uses for entrances. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

/** Loosely typed on purpose: motion-v's own Variants type is wider than the
 *  component prop types, so plain objects keep `:variants` assignments valid. */
type MotionProps = Record<string, any>;

export const springSoft: MotionProps = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 };
export const springSnap: MotionProps = { type: "spring", stiffness: 620, damping: 32, mass: 0.7 };

/** Row / card entrance: 4px lift, no bounce. */
export const fadeUp: MotionProps = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT } },
  exit: { opacity: 0, y: -3, transition: { duration: 0.1, ease: EASE_IN_OUT } },
};

/** Tab content: a hair of vertical travel so changes read as a swap. */
export const tabSwitch: MotionProps = {
  initial: { opacity: 0, y: 3 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.15, ease: EASE_OUT } },
  exit: { opacity: 0, y: -2, transition: { duration: 0.09, ease: EASE_IN_OUT } },
};

export const popIn: MotionProps = {
  initial: { opacity: 0, scale: 0.97 },
  animate: { opacity: 1, scale: 1, transition: springSoft },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.1, ease: EASE_IN_OUT } },
};

export const collapse: MotionProps = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1, transition: { height: springSnap, opacity: { duration: 0.12 } } },
  exit: { height: 0, opacity: 0, transition: { height: { duration: 0.13, ease: EASE_IN_OUT }, opacity: { duration: 0.08 } } },
};

/** Staggered delay for list entrances, capped so long lists do not crawl. */
export function stagger(index: number, step = 0.014, max = 14): number {
  return Math.min(index, max) * step;
}