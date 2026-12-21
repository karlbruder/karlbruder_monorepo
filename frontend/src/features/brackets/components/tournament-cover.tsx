import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useCompetitionCover } from "@/features/brackets/hooks/use-competition-cover";
import { tournamentYear } from "@/features/brackets/utils/tournament-display-name";
import "@/features/brackets/styles/tournament-cover.css";

export function TournamentCover({ id, name, startsAt, viewerKey, overview = false }: { id: number; name: string; startsAt: string; viewerKey: string; overview?: boolean }) {
  const { t } = useTranslation("common");
  const query = useCompetitionCover(id, viewerKey);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = query.data?.url;
  const coverAlt = t("coverOfTournament", { name });
  if (overview) return url && url !== failedUrl ? <img className="bc-cover" src={url} alt={coverAlt} onError={() => setFailedUrl(url)} /> : null;
  return <div className={`brackets-card-banner${url && url !== failedUrl ? " has-cover" : ""}`}>
    {url && url !== failedUrl ? <img src={url} alt={coverAlt} loading="lazy" onError={() => setFailedUrl(url)} /> : <span>{tournamentYear(startsAt)}</span>}
  </div>;
}
