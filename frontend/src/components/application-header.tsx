import type { AppLanguage } from "@/lib/i18n";
import { useTranslation } from "react-i18next";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { HeaderIcon } from "@/components/header-icon";
import { NavigationDrawer } from "@/components/navigation-drawer";
import type { WorkspaceDestination, WorkspaceNavigation } from "@/components/workspace-navigation";
import { WorkspaceNavigationLinks } from "@/components/workspace-navigation";
import { useAppearance } from "@/hooks/use-appearance";
import { confirmUnsavedNavigation } from "@/hooks/use-unsaved-form-guard";
import type { Appearance } from "@/hooks/use-appearance";
import guildLogo from "@/components/assets/guild-logo.png";
import { routes } from "@/routes";

type Props = {
  compact?: boolean;
  language: AppLanguage;
  onLanguageChange: (language: AppLanguage) => void;
  navigation: ReactNode;
  drawerNavigation: ReactNode;
  workspace?: WorkspaceNavigation;
  administration: WorkspaceDestination[];
  tournamentContext: boolean;
  sidebarExpanded?: boolean;
  onSidebarToggle?: () => void;
  routeKey: string;
  account?: {
    name?: string;
    email?: string;
    initials: string;
    photo?: string;
    onSignOut: () => Promise<void>;
  };
};

type Panel = "appearance" | "language" | "account";

const appearances: Appearance[] = ["light", "dark", "system"];

const languages = [
  { value: "pt", name: "Português", lang: "pt-BR" },
  { value: "en", name: "English", lang: "en" },
] as const;

export function ApplicationHeader({ language, onLanguageChange, navigation, drawerNavigation, workspace, administration, tournamentContext, sidebarExpanded, onSidebarToggle, routeKey, account, compact = false }: Props) {
  const { t } = useTranslation(["header", "common", "navigation"]);
  const { appearance, changeAppearance } = useAppearance();
  const [panel, setPanel] = useState<{ name: Panel; routeKey: string } | null>(null);
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const open = panel?.routeKey === routeKey ? panel.name : null;
  const header = useRef<HTMLElement>(null);
  const prefix = useId();
  const appearanceLabel = t("appearance");
  const languageLabel = t("language");
  const accountLabel = t("account");
  const photo = account?.photo !== failedPhoto ? account?.photo : undefined;
  const accountButtonLabel = !photo && account?.initials ? `${accountLabel} · ${account.initials}` : accountLabel;

  useEffect(() => {
    if (!open) return;

    function closeOutside(event: Event) {
      const target = event.target;
      if (!(target instanceof Element) || !header.current?.contains(target.closest(`[data-panel="${open}"]`))) {
        setPanel(null);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !open) return;

      event.preventDefault();
      setPanel(null);
      header.current?.querySelector<HTMLElement>(`[data-panel="${open}"] > button`)?.focus();
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function closeAndRestoreFocus(panel: Panel) {
    setPanel(null);
    header.current?.querySelector<HTMLElement>(`[data-panel="${panel}"] > button`)?.focus();
  }

  function toggle(panel: Panel) {
    setPanel(open === panel ? null : { name: panel, routeKey });
  }

  return (
    <header className={`application-header${compact ? " application-header-compact" : ""}`} ref={header}>
      <div className="application-header-inner">
        {!compact && <NavLink className="application-brand" to={account ? routes.home : routes.tournaments} aria-label="Karlbrüder" end>
          <img src={guildLogo} alt="" width="174" />
        </NavLink>}
        {!compact && <div className="application-navigation">
          <NavigationDrawer navigation={drawerNavigation} workspace={workspace} administration={administration} tournamentContext={tournamentContext} routeKey={routeKey} />
          <button className="header-icon-button desktop-sidebar-toggle" type="button" aria-label={t(sidebarExpanded ? "hideSidebar" : "showSidebar", { ns: "navigation" })} title={t(sidebarExpanded ? "hideSidebar" : "showSidebar", { ns: "navigation" })} aria-expanded={sidebarExpanded} aria-controls={workspace ? "application-main-navigation workspace-sidebar" : "application-main-navigation"} onClick={onSidebarToggle}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 5v14" /><path d={sidebarExpanded ? "M20 12H9m4-4-4 4 4 4" : "M9 12h11m-4-4 4 4-4 4"} /></svg>
          </button>
          <nav id="application-main-navigation" className="application-navigation-content" aria-label={t("mainNavigation")}>
            <span className="application-navigation-heading">{t("mainNavigation")}</span>
            {navigation}
          </nav>
        </div>}
        {workspace && <aside className="workspace-sidebar" id="workspace-sidebar" hidden={!sidebarExpanded}><nav aria-label={workspace.context ? `${workspace.context}: ${workspace.label}` : workspace.label}><WorkspaceNavigationLinks workspace={workspace} /></nav></aside>}
        <details className="application-utilities" open={compact && !account ? undefined : true} onKeyDown={event => {
          if (compact && event.key === "Escape" && !open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary hidden={!compact || Boolean(account)} className="header-icon-button" aria-label={t("utilities")} title={t("utilities")}><HeaderIcon name="settings" /></summary>
        <div className="application-tools">
          {!account && <>
          <div data-panel="appearance">
            <button
              className="header-icon-button"
              type="button"
              aria-label={appearanceLabel}
              aria-description={t(appearance)}
              title={`${appearanceLabel} · ${t(appearance)}`}
              aria-expanded={open === "appearance"}
              aria-controls={`${prefix}-appearance`}
              onClick={() => toggle("appearance")}
            >
              <HeaderIcon name={appearance} />
            </button>
            <div className="preference-popover" id={`${prefix}-appearance`} hidden={open !== "appearance"} role="group" aria-label={appearanceLabel}>
              {appearances.map(option => (
                <button key={option} className="preference-option" type="button" aria-pressed={appearance === option} onClick={() => {
                  changeAppearance(option);
                  closeAndRestoreFocus("appearance");
                }}>
                  <HeaderIcon name={option} />
                  {t(option)}
                  <HeaderIcon name="check" />
                </button>
              ))}
            </div>
          </div>
          <div data-panel="language">
            <button
              className="header-icon-button language-trigger"
              type="button"
              aria-label={`${languageLabel} · ${language.toUpperCase()}`}
              title={languageLabel}
              aria-expanded={open === "language"}
              aria-controls={`${prefix}-language`}
              onClick={() => toggle("language")}
            >
              <HeaderIcon name="globe" />
              <span>{language.toUpperCase()}</span>
              <HeaderIcon name="chevron" />
            </button>
            <div className="preference-popover" id={`${prefix}-language`} hidden={open !== "language"} role="group" aria-label={languageLabel}>
              {languages.map(option => (
                <button key={option.value} className="preference-option" type="button" aria-pressed={language === option.value} onClick={() => {
                  onLanguageChange(option.value);
                  closeAndRestoreFocus("language");
                }}>
                  <span lang={option.lang}>{option.name}</span>
                  <HeaderIcon name="check" />
                </button>
              ))}
            </div>
          </div>
          </>}
          {account && (
            <div className="application-account" data-panel="account">
              <button
                className="header-icon-button account-trigger"
                type="button"
                aria-label={accountButtonLabel}
                aria-expanded={open === "account"}
                aria-controls={`${prefix}-account`}
                onClick={() => toggle("account")}
              >
                <span className="account-avatar" aria-hidden="true">
                  {photo ? <img src={photo} alt="" width="32" height="32" referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)} />
                    : account.initials || <HeaderIcon name="person" />}
                </span>
                <span className="sidebar-account-name">{account.name || accountLabel}</span>
              </button>
              <div className="preference-popover account-popover" id={`${prefix}-account`} hidden={open !== "account"}>
                <div className="account-menu-identity">
                  <strong>{account.name || accountLabel}</strong>
                  {account.email && <small>{account.email}</small>}
                </div>
                <div className="account-preferences">
                  <div className="account-preference-row"><span>{appearanceLabel}</span><div className="account-preference-buttons" role="group" aria-label={appearanceLabel}>
                    {appearances.map(option => <button key={option} type="button" aria-label={t(option)} title={t(option)} aria-pressed={appearance === option} onClick={() => changeAppearance(option)}><HeaderIcon name={option} /></button>)}
                  </div></div>
                  <div className="account-preference-row"><span>{languageLabel}</span><div className="account-preference-buttons" role="group" aria-label={languageLabel}>
                    {languages.map(option => <button key={option.value} type="button" aria-label={option.name} title={option.name} lang={option.lang} aria-pressed={language === option.value} onClick={() => onLanguageChange(option.value)}>{option.value.toUpperCase()}</button>)}
                  </div></div>
                </div>
                <NavLink className="account-action" to={routes.password} onClick={() => setPanel(null)}>
                  <HeaderIcon name="password" />
                  {t("changePassword", { ns: "common" })}
                </NavLink>
                <button className="account-action account-sign-out" type="button" onClick={() => {
                  if (!confirmUnsavedNavigation(false)) return;
                  closeAndRestoreFocus("account");
                  void account.onSignOut();
                }}>
                  <HeaderIcon name="signOut" />
                  {t("signOut", { ns: "common" })}
                </button>
              </div>
            </div>
          )}
        </div>
        </details>
      </div>
    </header>
  );
}
