import { navDirection } from "./nav.js";

// Must subscribe before RouterProvider mounts: subscribers run in insertion order,
// so data-nav is set before the router calls startViewTransition.
export function installNavDirection(router, root) {
  return router.subscribe((state, { viewTransitionOpts: vt }) => {
    if (vt) root.dataset.nav = navDirection(vt.currentLocation.pathname, vt.nextLocation.pathname, state.historyAction);
  });
}
