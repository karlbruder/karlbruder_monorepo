import { Link } from "react-router-dom";
import { HeaderIcon } from "@/components/header-icon";

export type WorkspaceDestination = { href: string; label: string; current?: boolean; icon?: Parameters<typeof HeaderIcon>[0]["name"] };

export type WorkspaceNavigation = {
  label: string;
  context?: string;
  destinations: WorkspaceDestination[];
  transitions: WorkspaceDestination[];
};

export function WorkspaceNavigationLinks({ workspace, showLabel = true }: { workspace: WorkspaceNavigation; showLabel?: boolean }) {
  return <>
    {showLabel && <div className="workspace-navigation-label"><span className="workspace-context-mark"><HeaderIcon name={workspace.context ? "tournaments" : "administration"} /></span><div>{workspace.context && <span>{workspace.context}</span>}<strong>{workspace.label}</strong></div></div>}
    <div className="workspace-navigation-list">
      {workspace.destinations.map(item => <Link key={item.href} to={item.href} aria-current={item.current ? "page" : undefined}>{item.icon && <HeaderIcon name={item.icon} />}<span>{item.label}</span></Link>)}
    </div>
    <div className="workspace-navigation-transitions">
      {workspace.transitions.map(item => <Link key={item.href} to={item.href}><HeaderIcon name="arrow" /><span>{item.label}</span></Link>)}
    </div>
  </>;
}
