import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCompetitionCover } from "../api/competition";
import "../styles/tournament-cover.css";

export function tournamentYear(startsAt: string) {
  const date = new Date(startsAt);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("pt-BR", { year: "numeric", timeZone: "America/Sao_Paulo" }).format(date);
}

export function tournamentDisplayName(name: string, startsAt: string) {
  const year = tournamentYear(startsAt);
  const title = name.trim();
  if (!year) return title;
  // Replace an existing trailing edition year rather than duplicating it.
  return `${title.replace(/\s+(?:19|20)\d{2}$/, "")} ${year}`;
}

export function TournamentCover({ id, name, startsAt, viewerKey, overview = false }: { id: number; name: string; startsAt: string; viewerKey: string; overview?: boolean }) {
  const query = useQuery({ queryKey: ["competition-cover", id, viewerKey], queryFn: ({ signal }) => getCompetitionCover(id, signal), staleTime: 60_000, refetchInterval: 600_000 });
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = query.data?.url;
  if (overview) return url && url !== failedUrl ? <img className="bc-cover" src={url} alt={`Capa de ${name}`} onError={() => setFailedUrl(url)} /> : null;
  return <div className={`brackets-card-banner${url && url !== failedUrl ? " has-cover" : ""}`}>
    {url && url !== failedUrl ? <img src={url} alt={`Capa de ${name}`} loading="lazy" onError={() => setFailedUrl(url)} /> : <span>{tournamentYear(startsAt)}</span>}
  </div>;
}
