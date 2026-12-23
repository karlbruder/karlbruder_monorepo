import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSelection, saveSelection } from "@/features/tournament/api/tournament-tags";
import { useTournamentTags } from "@/features/tournament/hooks/use-tournament-tags";
import { EditDialog } from "@/components/edit-dialog";
import { captureSessionScope } from "@/lib/session-scope";
import { TagChoices } from "@/features/tournament/components/tag-choices";
import { TagPills } from "@/features/tournament/components/tag-pills";
import "@/features/tournament/components/tournament-tags.css";

type Common = { userId: string; tournamentId: number | string };

export function RegistrationTags({ userId, tournamentId, number, closed = false, staff = false }: Common & { number: string; closed?: boolean; staff?: boolean }) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const definitions = useTournamentTags({ userId, tournamentId });
  const selection = useQuery({ queryKey: ["registration-tags", userId, String(tournamentId), number, staff], queryFn: ({ signal }) => getSelection(userId, tournamentId, number, staff, signal) });
  const [draft, setDraft] = useState<number[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<"error" | "saved" | null>(null);
  const selected = draft ?? selection.data?.map(tag => tag.id) ?? [];
  async function submit(event: FormEvent) {
    event.preventDefault(); if (saving) return;
    setSaving(true); setMessage(null);
    const scope = captureSessionScope();
    try { const saved = await saveSelection(userId, tournamentId, number, selected, staff); if (!scope.isCurrent()) return; client.setQueryData(["registration-tags", userId, String(tournamentId), number, staff], saved); setDraft(null); setEditing(false); setMessage("saved"); }
    catch { if (scope.isCurrent()) setMessage("error"); }
    finally { setSaving(false); }
  }
  function cancelEditing() {
    setDraft(null);
    setMessage(null);
    setEditing(false);
  }
  if (staff) return <section className="staff-record-panel record-tag-summary">
    <div className="record-panel-heading"><h2>Tags</h2>
      {Boolean(definitions.data?.length) && selection.data && <button type="button" aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); setDraft(null); setMessage(null); setEditing(true); }}>{t("editTags")}</button>}
    </div>
    {(definitions.isPending || selection.isPending) && <p role="status">{t("loadingTagsEllipsis")}</p>}
    {(definitions.isError || selection.isError) && <p role="alert">{tCommon("couldNotLoadTags")} <button type="button" onClick={() => { void definitions.refetch(); void selection.refetch(); }}>{tCommon("retry")}</button></p>}
    {selection.data && <TagPills tags={selection.data} />}
    {definitions.data?.length === 0 && <p className="muted">{t("noTagsConfigured")}</p>}
    {message === "saved" && <p role="status">{t("tagsSaved")}</p>}
    {editing && definitions.data && <EditDialog title={t("editTags")} closeLabel={tCommon("close")} busy={saving} onClose={cancelEditing}>
      <form onSubmit={submit}>
        <TagChoices tags={definitions.data} selected={selected} onChange={setDraft} disabled={saving} staff />
        {message === "error" && <p role="alert">{t("couldNotSaveTags")}</p>}
        <div className="edit-dialog-actions"><button type="submit" disabled={saving}>{t("saveTags")}</button>
          <button type="button" disabled={saving} onClick={cancelEditing}>{tCommon("cancel")}</button></div>
      </form>
    </EditDialog>}
  </section>;
  if (!staff && definitions.data?.length === 0) return null;
  return <section className="registration-card tag-panel"><h2>{staff ? t("manageAthleteTags") : tCommon("yourTags")}</h2>
    {(definitions.isPending || selection.isPending) && <p role="status">{tCommon("loadingTags")}</p>}
    {(definitions.isError || selection.isError) && <p role="alert">{tCommon("couldNotLoadTags")} <button type="button" onClick={() => { void definitions.refetch(); void selection.refetch(); }}>{tCommon("retry")}</button></p>}
    {definitions.data && selection.data && <><TagPills tags={definitions.data.filter(tag => selected.includes(tag.id))} />
      {definitions.data.length === 0 ? <p>{t("noTagsConfigured")}</p> : <form onSubmit={submit}><TagChoices tags={definitions.data} selected={selected} onChange={setDraft} disabled={closed || saving} staff={staff} />
      <p>{closed ? t("registrationWindowClosedTags") : t("staffWillCheckEligibility")}</p>
      {!closed && <button type="submit" disabled={saving}>{t("saveTags")}</button>}</form>}
      {message === "saved" && <p role="status">{t("tagsSaved")}</p>}{message === "error" && <p role="alert">{t("couldNotSaveTags")}</p>}</>}
  </section>;
}
