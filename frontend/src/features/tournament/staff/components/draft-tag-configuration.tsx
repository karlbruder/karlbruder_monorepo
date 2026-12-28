import { useTranslation } from "react-i18next";
import { StaffTagDefinition } from "@/features/tournament/staff/components/staff-tag-definition";
import type { TournamentTagDraft } from "@/features/tournament/staff/types/tournament-draft";

export function DraftTagConfiguration({
  tags,
  tagName,
  tagDescription,
  onTagNameChange,
  onTagDescriptionChange,
  onAdd,
  onRemove,
}: {
  tags: TournamentTagDraft[];
  tagName: string;
  tagDescription: string;
  onTagNameChange: (value: string) => void;
  onTagDescriptionChange: (value: string) => void;
  onAdd: () => void;
  onRemove: (tag: TournamentTagDraft) => void;
}) {
  const { t } = useTranslation("registration");

  return (
    <section className="review-card staff-bracket-documents staff-tag-configuration">
      <h2>{t("tournamentTags")}</h2>
      <p>{t("configureTags")}</p>
      {tags.map(tag => (
        <StaffTagDefinition key={tag.name} name={tag.name} description={tag.eligibility_description}>
          <button type="button" onClick={() => onRemove(tag)}>
            {t("deleteTag")}
          </button>
        </StaffTagDefinition>
      ))}
      <label>
        {t("tagName")}
        <input type="text" maxLength={200} value={tagName} onChange={event => onTagNameChange(event.target.value)} />
      </label>
      <label>
        {t("eligibilityDescription")}
        <textarea value={tagDescription} onChange={event => onTagDescriptionChange(event.target.value)} />
      </label>
      <button type="button" onClick={onAdd}>{t("addTag")}</button>
    </section>
  );
}
