import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { getCompetitionCover } from "@/features/brackets/api/competition";
import { tournamentYear } from "@/features/brackets/utils/tournament-display-name";
import "@/features/brackets/styles/tournament-cover.css";

export function TournamentCover({ id, name, startsAt, viewerKey, overview = false }: { id: number; name: string; startsAt: string; viewerKey: string; overview?: boolean }) {
  const { t } = useTranslation("common");
  const query = useQuery({ queryKey: ["competition-cover", id, viewerKey], queryFn: ({ signal }) => getCompetitionCover(id, signal), staleTime: 60_000, refetchInterval: 600_000 });
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = query.data?.url;
  const coverAlt = t("coverOfTournament", { name });
  if (overview) return url && url !== failedUrl ? <img className="bc-cover" src={url} alt={coverAlt} onError={() => setFailedUrl(url)} /> : null;
  return <div className={`brackets-card-banner${url && url !== failedUrl ? " has-cover" : ""}`}>
    {url && url !== failedUrl ? <img src={url} alt={coverAlt} loading="lazy" onError={() => setFailedUrl(url)} /> : <span>{tournamentYear(startsAt)}</span>}
  </div>;
}
