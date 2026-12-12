/* Shared motion tokens.
 *
 * Tuned to be *visible*: the previous set ran at 100–160ms with 3–4px of
 * travel, which sits below the perception threshold — it read as "no
 * animation at all". Entrances now use 220–260ms with 8–10px of travel and a
 * light spring on anything that changes position, so state changes register
 * while still feeling like a devtools panel rather than a landing page.
 */

/** Expo-out: fast start, long settle — the curve Animate UI uses for entrances. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

/** Loosely typed on purpose: motion-v's own Variants type is wider than the
 *  component prop types, so plain objects keep `:variants` assignments valid. */
type MotionProps = Record<string, any>;

export const springSoft: MotionProps = { type: "spring", stiffness: 320, damping: 26, mass: 0.9 };
export const springSnap: MotionProps = { type: "spring", stiffness: 520, damping: 30, mass: 0.7 };
/** For shared-layout pills: damped enough that it settles without wobbling. */
export const springLayout: MotionProps = { type: "spring", stiffness: 480, damping: 38, mass: 0.8 };

/** Row / card entrance: 10px lift, no bounce. */
export const fadeUp: MotionProps = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.26, ease: EASE_OUT } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.14, ease: EASE_IN_OUT } },
};

/** Tab / module content: enough vertical travel that the swap reads as motion. */
export const tabSwitch: MotionProps = {
  initial: { opacity: 0, y: 8, scale: 0.995 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: EASE_OUT } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.14, ease: EASE_IN_OUT } },
};

/** Popovers, menus, dialogs. */
export const popIn: MotionProps = {
  initial: { opacity: 0, scale: 0.94, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0, transition: springSoft },
  exit: { opacity: 0, scale: 0.97, y: -4, transition: { duration: 0.13, ease: EASE_IN_OUT } },
};

/** Expand / collapse of nested rows. */
export const collapse: MotionProps = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1, transition: { height: springSnap, opacity: { duration: 0.16 } } },
  exit: { height: 0, opacity: 0, transition: { height: { duration: 0.18, ease: EASE_IN_OUT }, opacity: { duration: 0.12 } } },
};

/** Dialog overlay fade. */
export const overlayFade: MotionProps = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.18, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: 0.14, ease: EASE_IN_OUT } },
};

/** Pointer feedback shared by every clickable surface. */
export const pressable: MotionProps = {
  whileHover: { scale: 1.04 },
  whilePress: { scale: 0.94 },
  transition: springSnap,
};

/** Staggered delay for list entrances, capped so long lists do not crawl. */
export function stagger(index: number, step = 0.035, max = 10): number {
  return Math.min(index, max) * step;
}