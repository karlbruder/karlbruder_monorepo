import { Link } from "react-router-dom";

export type WorkspaceDestination = { href: string; label: string; current?: boolean };

export type WorkspaceNavigation = {
  label: string;
  destinations: WorkspaceDestination[];
  transitions: WorkspaceDestination[];
};

export function WorkspaceNavigationLinks({ workspace, showLabel = true }: { workspace: WorkspaceNavigation; showLabel?: boolean }) {
  return <>
    {showLabel && <p className="workspace-navigation-label">{workspace.label}</p>}
    <div className="workspace-navigation-list">
      {workspace.destinations.map(item => <Link key={item.href} to={item.href} aria-current={item.current ? "page" : undefined}>{item.label}</Link>)}
    </div>
    <div className="workspace-navigation-transitions">
      {workspace.transitions.map(item => <Link key={item.href} to={item.href}>{item.label}</Link>)}
    </div>
  </>;
}
