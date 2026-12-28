import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useTournamentCover } from "@/features/tournament/hooks/use-tournament-cover";
import { DefaultTournamentCover } from "@/features/tournament/components/default-tournament-cover";
import "@/features/tournament/components/tournament-cover.css";

export function TournamentCover({ id, name, startsAt, viewerKey, overview = false }: { id: number; name: string; startsAt: string; viewerKey: string; overview?: boolean }) {
  const { t } = useTranslation("common");
  const query = useTournamentCover(id, viewerKey);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = query.data?.url;
  const coverAlt = t("coverOfTournament", { name });
  const fallback = <DefaultTournamentCover id={id} name={name} startsAt={startsAt} />;
  if (overview) return url && url !== failedUrl ? <img className="bc-cover" src={url} alt={coverAlt} onError={() => setFailedUrl(url)} /> : <div className="bc-default-cover">{fallback}</div>;
  return <div className={`brackets-card-banner${url && url !== failedUrl ? " has-cover" : " has-default-cover"}`}>
    {url && url !== failedUrl ? <img src={url} alt={coverAlt} loading="lazy" onError={() => setFailedUrl(url)} /> : fallback}
  </div>;
}
