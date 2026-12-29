import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

type Guard = {
  dirty: Set<Element>;
  path: string;
  pathname: string;
  index: number | null;
  restoring: boolean;
  message: string;
};

let activeGuard: Guard | undefined;

function discardRemovedRegions(guard: Guard) {
  for (const region of guard.dirty) if (!region.isConnected) guard.dirty.delete(region);
}

export function confirmUnsavedNavigation(clear = true): boolean {
  if (activeGuard) discardRemovedRegions(activeGuard);
  if (!activeGuard?.dirty.size) return true;
  if (!window.confirm(activeGuard.message)) return false;
  if (clear) activeGuard.dirty.clear();
  return true;
}

// Register before the router so a cancelled Back cannot unmount the edited form.
if (typeof window !== "undefined") window.addEventListener("popstate", event => {
  const guard = activeGuard;
  if (!guard) return;
  discardRemovedRegions(guard);
  if (guard.restoring) { guard.restoring = false; event.stopImmediatePropagation(); return; }
  const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (!guard.dirty.size || next === guard.path) return;
  if (window.confirm(guard.message)) { guard.dirty.clear(); return; }
  event.stopImmediatePropagation();
  const destinationIndex = typeof event.state?.idx === "number" ? event.state.idx : null;
  if (guard.index !== null && destinationIndex !== null && guard.index !== destinationIndex) {
    guard.restoring = true;
    window.history.go(guard.index - destinationIndex);
  } else {
    window.history.replaceState(window.history.state, "", guard.path);
  }
}, true);

export function useUnsavedFormGuard(message: string) {
  const location = useLocation();
  const guard = useRef<Guard>({ path: `${location.pathname}${location.search}${location.hash}`, pathname: location.pathname, dirty: new Set(), index: null, restoring: false, message });

  useLayoutEffect(() => {
    const next = `${location.pathname}${location.search}${location.hash}`;
    if (location.pathname !== guard.current.pathname) guard.current.dirty.clear();
    guard.current.path = next;
    guard.current.pathname = location.pathname;
    guard.current.message = message;
    if (typeof window.history.state?.idx === "number") guard.current.index = window.history.state.idx;
  }, [location, message]);

  useLayoutEffect(() => {
    const changed = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-unsaved-ignore], form[role='search']")) return;
      const form = target.closest("form, [data-unsaved-region]");
      if (form) {
        guard.current.dirty.add(form);
        if (typeof window.history.state?.idx === "number") guard.current.index = window.history.state.idx;
      }
    };
    const saved = (event: Event) => {
      if (event.target instanceof Element) guard.current.dirty.delete(event.target);
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      discardRemovedRegions(guard.current);
      if (!guard.current.dirty.size) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const click = (event: MouseEvent) => {
      discardRemovedRegions(guard.current);
      if (!guard.current.dirty.size || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target || link.origin !== window.location.origin) return;
      const destination = `${link.pathname}${link.search}${link.hash}`;
      if (destination === guard.current.path) return;
      if (!confirmUnsavedNavigation()) { event.preventDefault(); event.stopPropagation(); }
    };
    const currentGuard = guard.current;
    activeGuard = currentGuard;
    document.addEventListener("input", changed, true);
    document.addEventListener("change", changed, true);
    document.addEventListener("form-saved", saved, true);
    document.addEventListener("click", click, true);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      document.removeEventListener("input", changed, true);
      document.removeEventListener("change", changed, true);
      document.removeEventListener("form-saved", saved, true);
      document.removeEventListener("click", click, true);
      window.removeEventListener("beforeunload", beforeUnload);
      if (activeGuard === currentGuard) activeGuard = undefined;
    };
  }, [message]);
}
