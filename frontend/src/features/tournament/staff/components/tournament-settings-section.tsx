import type { ReactNode } from "react";
import { HeaderIcon } from "@/components/header-icon";

type IconName = Parameters<typeof HeaderIcon>[0]["name"];

export function TournamentSettingsSection({ title, icon, children }: {
  title: string;
  icon: IconName;
  children: ReactNode;
}) {
  return (
    <details className="tournament-settings-section" open>
      <summary>
        <span className="tournament-settings-section-icon"><HeaderIcon name={icon} /></span>
        <span className="tournament-settings-section-title">{title}</span>
        <HeaderIcon name="chevron" />
      </summary>
      <div className="tournament-settings-section-content">{children}</div>
    </details>
  );
}
