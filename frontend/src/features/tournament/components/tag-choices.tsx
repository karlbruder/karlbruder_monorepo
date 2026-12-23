import { useTranslation } from "react-i18next";
import type { TournamentTag } from "@/features/tournament/api/tournament-tags";
import "@/features/tournament/components/tournament-tags.css";

export function TagChoices({ tags, selected, onChange, disabled, staff = false }: { tags: TournamentTag[]; selected: number[]; onChange: (ids: number[]) => void; disabled?: boolean; staff?: boolean }) {
  const { t } = useTranslation("registration");
  return <fieldset className="tag-choices" disabled={disabled}><legend>{t("selectApplicableTags")}</legend>
    <p>{staff ? t("optionalSelectAllStaff") : t("optionalSelectAny")}</p>
    {tags.map(tag => <label className="tag-choice" key={tag.id}><input type="checkbox" checked={selected.includes(tag.id)} onChange={event => onChange(event.target.checked ? [...selected, tag.id] : selected.filter(id => id !== tag.id))} /><span><strong>{tag.name}</strong><span>{tag.eligibility_description}</span></span></label>)}
  </fieldset>;
}
