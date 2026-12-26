import { useTranslation } from "react-i18next";
import { clubLabel } from "@/features/brackets/utils/bracket-view";

export function AthleteIdentity({ name, club, winner = false }: {
  name?: string;
  club?: string;
  winner?: boolean;
}) {
  const { t: tr } = useTranslation("bracket");
  return (
    <b className="bc-athlete-identity">
      {name || tr("athleteLabel")}
      <small className="bc-athlete-club">{(clubLabel(club) || tr("clubNotSpecified"))}</small>
      {winner && <em>{tr("winner")}</em>}
    </b>
  );
}
