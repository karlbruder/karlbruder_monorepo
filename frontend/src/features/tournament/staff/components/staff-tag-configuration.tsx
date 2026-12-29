import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { deleteTag, saveTag } from "@/features/tournament/staff/api/tournament-tags";
import { TagRequestError } from "@/features/tournament/api/tournament-tags";
import { tagsKey, useTournamentTags } from "@/features/tournament/hooks/use-tournament-tags";
import { StaffTagDefinition } from "@/features/tournament/staff/components/staff-tag-definition";
import "@/features/tournament/components/tournament-tags.css";
import type { registrationTranslations } from "@/locales/registration";
import type { TournamentTag } from "@/features/tournament/api/schemas";

type RegistrationKey = keyof typeof registrationTranslations.pt;

export function StaffTagConfiguration({ userId, tournamentId }: { userId: string; tournamentId: number | string }) {
  const { t } = useTranslation("registration");
  const { t: tCommon } = useTranslation("common");
  const client = useQueryClient(); const tags = useTournamentTags({ userId, tournamentId });
  const [editing, setEditing] = useState<number | "new" | null>(null); const [name, setName] = useState(""); const [description, setDescription] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null); const [pending, setPending] = useState(false); const [message, setMessage] = useState<RegistrationKey | "">("");
  function edit(tag?: TournamentTag) { setEditing(tag?.id ?? "new"); setName(tag?.name ?? ""); setDescription(tag?.eligibility_description ?? ""); setMessage(""); }
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (pending || editing === null) return; const form = event.currentTarget; setPending(true); setMessage("");
    try { await saveTag(userId, tournamentId, { name, eligibility_description: description }, editing === "new" ? undefined : editing); form.dispatchEvent(new Event("form-saved", { bubbles: true })); await client.invalidateQueries({ queryKey: tagsKey(userId, tournamentId) }); setEditing(null); setMessage("tagSaved"); }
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
