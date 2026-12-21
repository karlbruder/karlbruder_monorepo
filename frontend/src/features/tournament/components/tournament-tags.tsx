import { useTranslation } from "react-i18next";
import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteTag, getSelection, saveSelection, saveTag, TagRequestError, type TournamentTag } from "@/features/tournament/api/tournament-tags";
import { tagsKey, useTournamentTags } from "@/features/tournament/hooks/use-tournament-tags";
import { EditDialog } from "@/components/edit-dialog";
import { captureSessionScope } from "@/lib/session-scope";
import "@/features/tournament/components/tournament-tags.css";
import type { registrationTranslations } from "@/locales/registration";

type RegistrationKey = keyof typeof registrationTranslations.pt;
type Common = { userId: string; tournamentId: number | string };
export function StaffTagDefinition({
  name,
  description,
  children,
}: {
  name: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="tag-definition">
      <strong>{name}</strong>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function TagPills({ tags }: { tags: TournamentTag[] }) {
  const { t } = useTranslation("registration");
  return tags.length ? <ul className="tag-pills" aria-label={t("selectedTags")}>{tags.map(tag => <li key={tag.id}>{tag.name}</li>)}</ul> : <span>{t("noTags")}</span>;
}
export function TagChoices({ tags, selected, onChange, disabled, staff = false }: { tags: TournamentTag[]; selected: number[]; onChange: (ids: number[]) => void; disabled?: boolean; staff?: boolean }) {
  const { t } = useTranslation("registration");
  return <fieldset className="tag-choices" disabled={disabled}><legend>{t("selectApplicableTags")}</legend>
    <p>{staff ? t("optionalSelectAllStaff") : t("optionalSelectAny")}</p>
    {tags.map(tag => <label className="tag-choice" key={tag.id}><input type="checkbox" checked={selected.includes(tag.id)} onChange={event => onChange(event.target.checked ? [...selected, tag.id] : selected.filter(id => id !== tag.id))} /><span><strong>{tag.name}</strong><span>{tag.eligibility_description}</span></span></label>)}
  </fieldset>;
}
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
export function StaffTagConfiguration({ userId, tournamentId }: Common) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const client = useQueryClient(); const tags = useTournamentTags({ userId, tournamentId });
  const [editing, setEditing] = useState<number | "new" | null>(null); const [name, setName] = useState(""); const [description, setDescription] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null); const [pending, setPending] = useState(false); const [message, setMessage] = useState<RegistrationKey | "">("");
  function edit(tag?: TournamentTag) { setEditing(tag?.id ?? "new"); setName(tag?.name ?? ""); setDescription(tag?.eligibility_description ?? ""); setMessage(""); }
  async function submit(event: FormEvent) { event.preventDefault(); if (pending || editing === null) return; setPending(true); setMessage("");
    try { await saveTag(userId, tournamentId, { name, eligibility_description: description }, editing === "new" ? undefined : editing); await client.invalidateQueries({ queryKey: tagsKey(userId, tournamentId) }); setEditing(null); setMessage("tagSaved"); }
    catch { setMessage("couldNotSaveTag"); } finally { setPending(false); }
  }
  async function remove(id: number) { if (pending) return; setPending(true); setMessage(""); try { await deleteTag(userId, tournamentId, id); await client.invalidateQueries({ queryKey: tagsKey(userId, tournamentId) }); setConfirmDelete(null); setMessage("tagDeleted"); } catch (error) { setMessage(error instanceof TagRequestError && error.status === 409 ? "tagInUseCannotDelete" : "couldNotDeleteTag"); } finally { setPending(false); } }
  const messageIsError = message === "couldNotSaveTag" || message === "tagInUseCannotDelete" || message === "couldNotDeleteTag";
  return <section className="review-card tag-panel staff-bracket-documents staff-tag-configuration"><h2>{t("tournamentTags")}</h2><p>{t("configureTags")}</p>
    <button type="button" onClick={() => edit()}>{t("addTag")}</button>
    {tags.isPending && <p role="status">{tCommon("loadingTags")}</p>}{tags.isError && <p role="alert">{tCommon("couldNotLoadTags")} <button type="button" onClick={() => void tags.refetch()}>{tCommon("retry")}</button></p>}
    {tags.data?.length === 0 && <p>{t("noTagsConfiguredShort")}</p>}
    {tags.data?.map(tag => <StaffTagDefinition key={tag.id} name={tag.name} description={tag.eligibility_description}><button type="button" onClick={() => edit(tag)}>{tCommon("edit")}</button>{" "}{confirmDelete === tag.id ? <><button type="button" disabled={pending} onClick={() => void remove(tag.id)}>{t("confirmDeletion")}</button>{" "}<button type="button" onClick={() => setConfirmDelete(null)}>{tCommon("cancel")}</button></> : <button type="button" onClick={() => setConfirmDelete(tag.id)}>{t("deleteTag")}</button>}</StaffTagDefinition>)}
    {editing !== null && <form onSubmit={submit} className="tag-editor"><label>{t("tagName")}<input required maxLength={200} value={name} onChange={event => setName(event.target.value)} /></label><label>{t("eligibilityDescription")}<textarea required value={description} onChange={event => setDescription(event.target.value)} /></label><button disabled={pending} type="submit">{t("saveTag")}</button>{" "}<button type="button" onClick={() => setEditing(null)}>{tCommon("cancel")}</button></form>}
    {message && <p role={messageIsError ? "alert" : "status"}>{t(message)}</p>}
  </section>;
}
