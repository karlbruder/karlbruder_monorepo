import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useTagSelection } from "@/features/tournament/hooks/use-tag-selection";
import { TagChoices } from "@/features/tournament/components/tag-choices";
import { TagPills } from "@/features/tournament/components/tag-pills";
import { getStaffSelection, saveStaffSelection } from "@/features/tournament/staff/api/tournament-tags";
import { EditDialog } from "@/components/edit-dialog";
import "@/features/tournament/components/tournament-tags.css";

export function StaffRegistrationTags({ userId, tournamentId, number }: { userId: string; tournamentId: number | string; number: string }) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const [editing, setEditing] = useState(false);
  const { definitions, selection, selected, setDraft, saving, message, submit, reset } = useTagSelection({
    userId, tournamentId,
    queryKey: ["staff-registration-tags", userId, String(tournamentId), number],
    load: signal => getStaffSelection(userId, tournamentId, number, signal),
    save: tagIds => saveStaffSelection(userId, tournamentId, number, tagIds),
    onSaved: () => setEditing(false),
  });
  function cancelEditing() {
    reset();
    setEditing(false);
  }
  return <section className="staff-record-panel record-tag-summary">
    <div className="record-panel-heading"><h2>Tags</h2>
      {Boolean(definitions.data?.length) && selection.data && <button type="button" aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); reset(); setEditing(true); }}>{t("editTags")}</button>}
    </div>
    {(definitions.isPending || selection.isPending) && <p role="status">{t("loadingTagsEllipsis")}</p>}
    {(definitions.isError || selection.isError) && <p role="alert">{tCommon("couldNotLoadTags")} <button type="button" onClick={() => { void definitions.refetch(); void selection.refetch(); }}>{tCommon("retry")}</button></p>}
    {selection.data && <TagPills tags={selection.data} />}
    {definitions.data?.length === 0 && <p className="muted">{t("noTagsConfigured")}</p>}
    {message === "saved" && <p role="status">{t("tagsSaved")}</p>}
    {editing && definitions.data && <EditDialog title={t("editTags")} closeLabel={tCommon("close")} busy={saving} onClose={cancelEditing}>
      <form onSubmit={submit}>
        <TagChoices tags={definitions.data} selected={selected} onChange={setDraft} disabled={saving} hint={t("optionalSelectAllStaff")} />
        {message === "error" && <p role="alert">{t("couldNotSaveTags")}</p>}
        <div className="edit-dialog-actions"><button type="submit" disabled={saving}>{t("saveTags")}</button>
          <button type="button" disabled={saving} onClick={cancelEditing}>{tCommon("cancel")}</button></div>
      </form>
    </EditDialog>}
  </section>;
}
