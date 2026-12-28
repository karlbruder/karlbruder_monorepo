import { useTranslation } from "react-i18next";
import { getSelection, saveSelection } from "@/features/tournament/api/tournament-tags";
import { useTagSelection } from "@/features/tournament/hooks/use-tag-selection";
import { TagChoices } from "@/features/tournament/components/tag-choices";
import { TagPills } from "@/features/tournament/components/tag-pills";
import "@/features/tournament/components/tournament-tags.css";

export function RegistrationTags({ userId, tournamentId, number, closed = false }: { userId: string; tournamentId: number | string; number: string; closed?: boolean }) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const { definitions, selection, selected, setDraft, saving, message, submit } = useTagSelection({
    userId, tournamentId,
    queryKey: ["registration-tags", userId, String(tournamentId), number],
    load: signal => getSelection(userId, tournamentId, number, signal),
    save: tagIds => saveSelection(userId, tournamentId, number, tagIds),
  });
  if (definitions.data?.length === 0) return null;
  return <section className="registration-card tag-panel"><h2>{tCommon("yourTags")}</h2>
    {(definitions.isPending || selection.isPending) && <p role="status">{tCommon("loadingTags")}</p>}
    {(definitions.isError || selection.isError) && <p role="alert">{tCommon("couldNotLoadTags")} <button type="button" onClick={() => { void definitions.refetch(); void selection.refetch(); }}>{tCommon("retry")}</button></p>}
    {definitions.data && selection.data && <><TagPills tags={definitions.data.filter(tag => selected.includes(tag.id))} />
      <form onSubmit={submit}><TagChoices tags={definitions.data} selected={selected} onChange={setDraft} disabled={closed || saving} hint={t("optionalSelectAny")} />
      <p>{closed ? t("registrationWindowClosedTags") : t("staffWillCheckEligibility")}</p>
      {!closed && <button type="submit" disabled={saving}>{t("saveTags")}</button>}</form>
      {message === "saved" && <p role="status">{t("tagsSaved")}</p>}{message === "error" && <p role="alert">{t("couldNotSaveTags")}</p>}</>}
  </section>;
}
