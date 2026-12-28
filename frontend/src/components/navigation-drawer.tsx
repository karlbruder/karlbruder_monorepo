import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { HeaderIcon } from "@/components/header-icon";
import { WorkspaceNavigationLinks, type WorkspaceDestination, type WorkspaceNavigation } from "@/components/workspace-navigation";

function focusDestination() {
  window.requestAnimationFrame(() => {
    const content = document.querySelector<HTMLElement>(".workspace-content") ?? document.body;
    const focusHeading = () => {
      const heading = content.querySelector<HTMLElement>("main h1, main h2, [role=main] h1, [role=main] h2");
      if (!heading) return false;
      heading.tabIndex = -1;
      heading.focus();
      return true;
    };
    if (focusHeading()) return;
    const observer = new MutationObserver(() => { if (focusHeading()) observer.disconnect(); });
    observer.observe(content, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 5000);
  });
}

export function NavigationDrawer({ navigation, workspace, administration, tournamentContext, routeKey }: {
  navigation: ReactNode;
  workspace?: WorkspaceNavigation;
  administration: WorkspaceDestination[];
  tournamentContext: boolean;
  routeKey: string;
}) {
  const { t } = useTranslation(["navigation", "header"]);
  const [open, setOpen] = useState(false);
  const [context, setContext] = useState<"main" | "workspace">(tournamentContext ? "workspace" : "main");
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef<string | null>(null);
  const active = useRef(false);
  const id = useId();
  const navigate = useNavigate();

  useEffect(() => {
    const onBack = () => {
      if (!active.current) return;
      active.current = false;
      setOpen(false);
      if (pending.current !== null) {
        const target = pending.current;
        pending.current = null;
        navigate(target);
        focusDestination();
      } else trigger.current?.focus();
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, [navigate]);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.contains(document.activeElement)) {
      dialog.current.querySelector<HTMLElement>("button")?.focus();
    }
  }, [context, open]);

  function openDrawer() {
    setContext(tournamentContext && workspace ? "workspace" : "main");
    active.current = true;
    window.history.pushState({ ...window.history.state, navigationDrawer: true }, "");
    setOpen(true);
  }
  function dismiss() {
    if (active.current) window.history.back();
  }

  return <>
    <button ref={trigger} className="header-icon-button application-menu-button" type="button" aria-label={t("navigationMenu", { ns: "header" })} aria-expanded={open} aria-controls={id} onClick={openDrawer}><HeaderIcon name="menu" /><span>{t("menu")}</span></button>
    <dialog id={id} ref={dialog} className="navigation-drawer" aria-label={t("navigationMenu", { ns: "header" })} onCancel={event => { event.preventDefault(); dismiss(); }} onKeyDown={event => {
      if (event.key !== "Tab") return;
      const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), summary, [tabindex]:not([tabindex='-1'])"))
        .filter(element => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }} onClick={event => {
      if (event.target === event.currentTarget) { dismiss(); return; }
      const anchor = (event.target as HTMLElement).closest("a");
      if (!anchor || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || anchor.target) return;
      event.preventDefault();
      pending.current = `${anchor.pathname}${anchor.search}${anchor.hash}`;
      dismiss();
    }} data-route-key={routeKey}>
      <div className="navigation-drawer-inner">
        <div className="navigation-drawer-heading"><div>{context === "workspace" && workspace?.context && <span className="navigation-drawer-kicker">{workspace.context}</span>}<strong>{context === "workspace" && workspace ? workspace.label : t("mainMenu")}</strong></div><button className="navigation-drawer-close" type="button" autoFocus onClick={dismiss} aria-label={t("closeMenu")}><span aria-hidden="true">×</span></button></div>
        {context === "workspace" && workspace ? <>
          <button className="navigation-drawer-context" type="button" onClick={() => setContext("main")}>← {t("mainMenu")}</button>
          <nav aria-label={workspace.label}><WorkspaceNavigationLinks workspace={workspace} showLabel={false} /></nav>
        </> : <nav className="navigation-drawer-main" aria-label={t("mainNavigation", { ns: "header" })}>
          {navigation}
          {!!administration.length && <details><summary>{t("administration")}</summary><div className="workspace-navigation-list">{administration.map(item => <a key={item.href} href={item.href} aria-current={item.current ? "page" : undefined}>{item.label}</a>)}</div></details>}
          {tournamentContext && workspace && <button className="navigation-drawer-context" type="button" onClick={() => setContext("workspace")}>{workspace.label} →</button>}
        </nav>}
      </div>
    </dialog>
  </>;
}
