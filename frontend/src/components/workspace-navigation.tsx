import { Link } from "react-router-dom";

export type WorkspaceDestination = { href: string; label: string; current?: boolean };

export type WorkspaceNavigation = {
  label: string;
  context?: string;
  destinations: WorkspaceDestination[];
  transitions: WorkspaceDestination[];
};

export function WorkspaceNavigationLinks({ workspace, showLabel = true }: { workspace: WorkspaceNavigation; showLabel?: boolean }) {
  return <>
    {showLabel && <div className="workspace-navigation-label">{workspace.context && <span>{workspace.context}</span>}<strong>{workspace.label}</strong></div>}
    <div className="workspace-navigation-list">
      {workspace.destinations.map(item => <Link key={item.href} to={item.href} aria-current={item.current ? "page" : undefined}>{item.label}</Link>)}
    </div>
    <div className="workspace-navigation-transitions">
      {workspace.transitions.map(item => <Link key={item.href} to={item.href}>{item.label}</Link>)}
    </div>
  </>;
}
