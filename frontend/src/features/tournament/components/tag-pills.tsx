import { useTranslation } from "react-i18next";
import type { TournamentTag } from "@/features/tournament/api/tournament-tags";
import "@/features/tournament/components/tournament-tags.css";

export function TagPills({ tags }: { tags: TournamentTag[] }) {
  const { t } = useTranslation("registration");
  return tags.length ? <ul className="tag-pills" aria-label={t("selectedTags")}>{tags.map(tag => <li key={tag.id}>{tag.name}</li>)}</ul> : <span>{t("noTags")}</span>;
}
