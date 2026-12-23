import { captureSessionScope } from "@/lib/session-scope";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { StaffTournamentError, useManageTournamentDocument, usePublishTournamentDocument, useStaffPolicyDocuments } from "@/features/tournament/api/staff-tournaments";
import { useAdditionalTournamentDocuments } from "@/features/tournament/api/use-additional-tournament-documents";
import type { PolicyPurpose } from "@/features/tournament/api/tournaments";
import { TournamentDocumentButton } from "@/features/tournament/components/tournament-document-button";
import { tournamentPolicies } from "@/features/tournament/utils/tournament-policies";
import { appCopy, type AppLanguage } from "@/utils/app-copy";

type Props = { userId: string; tournamentId: number; language: AppLanguage };
const maxBytes = 10 * 1024 * 1024;

function StaffDocumentUpload({ userId, tournamentId, language, purpose, label, document, children, onRemoved }: Props & {
  purpose?: PolicyPurpose;
  label: string;
  document?: { id: number; document_id: number; title: string; original_file_name: string; is_public?: boolean };
  children?: ReactNode;
  onRemoved?: () => void;
}) {
  const inputId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [managementError, setManagementError] = useState(false);
  const [visibilityError, setVisibilityError] = useState(false);
  const [saved, setSaved] = useState<"published" | "updated" | "removed" | "public" | "private" | null>(null);
  const editToggle = useRef<HTMLButtonElement>(null);
  const removeToggle = useRef<HTMLButtonElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const restoreEditFocus = useRef(false);
  const [error, setError] = useState<"empty" | "large" | "type" | "name" | "publish" | null>(null);
  const publish = usePublishTournamentDocument(userId, tournamentId, purpose);
  const manage = useManageTournamentDocument(userId, tournamentId, document?.document_id ?? 0);
  const pending = publish.isPending || manage.isPending;
  const en = language === "en";
  const action = purpose
    ? (document ? (en ? "Replace" : "Substituir") : (en ? "Upload file" : "Enviar arquivo"))
    : document ? (en ? "Replace" : "Substituir") : (en ? "Add document" : "Adicionar documento");
  const errors = {
    empty: en ? "Choose a file with content." : "Selecione um arquivo com conteúdo.",
    large: en ? "Choose a file up to 10 MiB." : "Escolha um arquivo de até 10 MiB.",
    type: en ? "Choose a PDF, JPEG, or PNG file." : "Escolha um arquivo PDF, JPEG ou PNG.",
    name: en ? "Use a file name with up to 255 characters." : "Use um nome de arquivo com até 255 caracteres.",
    publish: en ? "Could not publish the file. Try again." : "Não foi possível publicar o arquivo. Tente novamente.",
  };

  useEffect(() => {
    if (open) (titleInput.current ?? fileInput.current)?.focus();
  }, [open]);
  useEffect(() => { if (editing) editInput.current?.focus(); }, [editing]);
  useEffect(() => {
    if (!pending && restoreEditFocus.current) {
      restoreEditFocus.current = false;
      editToggle.current?.focus();
    }
  }, [pending]);

  function closeForm() {
    setOpen(false);
    setFile(null);
    setTitle("");
    setError(null);
    toggle.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !file || (!purpose && !document && !title.trim())) return;
    if (!file.size) return setError("empty");
    if (file.size > maxBytes) return setError("large");
    if ([...file.name].length > 255) return setError("name");
    setError(null);
    const scope = captureSessionScope();
    try {
      if (document) await manage.mutateAsync({ action: "replace", file, purpose });
      else await publish.mutateAsync({ file, title: purpose ? undefined : title.trim() });
      if (scope.isCurrent()) { closeForm(); setSaved("published"); }
    } catch (caught) {
      if (!scope.isCurrent()) return;
      const status = caught instanceof StaffTournamentError ? caught.status : undefined;
      setError(status === 413 ? "large" : status === 415 ? "type" : "publish");
    }
  }

  async function changeDocument(action: "rename" | "remove") {
    if (pending || !document || (action === "rename" && !title.trim())) return;
    setManagementError(false);
    const scope = captureSessionScope();
    try {
      await manage.mutateAsync(action === "rename" ? { action, title } : { action });
      if (!scope.isCurrent()) return;
      setEditing(false);
      setRemoving(false);
      setSaved(action === "rename" ? "updated" : "removed");
      if (action === "rename") restoreEditFocus.current = true;
      else if (onRemoved) onRemoved();
      else toggle.current?.focus();
    } catch {
      if (scope.isCurrent()) setManagementError(true);
    }
  }

  async function changeVisibility(isPublic: boolean) {
    if (pending || !document) return;
    setVisibilityError(false);
    setSaved(null);
    const scope = captureSessionScope();
    try {
      await manage.mutateAsync({ action: "visibility", isPublic });
      if (scope.isCurrent()) setSaved(isPublic ? "public" : "private");
    } catch {
      if (scope.isCurrent()) setVisibilityError(true);
    }
  }

  return (
    <section className="staff-policy-row" aria-labelledby={`${inputId}-title`}>
      <div className="staff-policy-heading">
        <div>
          <h3 id={`${inputId}-title`}>{label}</h3>
          {document ? (
            <>{purpose && <p>{document.title}</p>}<TournamentDocumentButton key={document.id} label={purpose ? document.original_file_name : `${document.title} · ${document.original_file_name}`} className="staff-policy-file"
              tournamentId={tournamentId} purpose={purpose} versionId={document.id} userId={userId} language={language}>
              {document.original_file_name} <span aria-hidden="true">↗</span>
            </TournamentDocumentButton></>
          ) : purpose && <p>{en ? "No file published." : "Nenhum arquivo publicado."}</p>}
        </div>
        <div className="staff-policy-actions">
        {document && <><button ref={editToggle} type="button" disabled={pending || open || removing} onClick={() => { setTitle(document.title); setSaved(null); setManagementError(false); setEditing(true); }}>{en ? "Edit title" : "Editar título"}</button>
          <button ref={removeToggle} type="button" disabled={pending || open || editing} onClick={() => { setSaved(null); setManagementError(false); setRemoving(true); }}>{en ? "Remove" : "Remover"}</button></>}
        <button ref={toggle} type="button" aria-expanded={open} aria-controls={`${inputId}-form`}
          aria-disabled={pending || editing || removing}
          onClick={() => {
            if (pending || editing || removing) return;
            if (open) closeForm();
            else { publish.reset(); setOpen(true); }
          }}>
          {action}
        </button>
        </div>
      </div>
      {document && (
        <div className="staff-policy-visibility">
          <label>
            <input type="checkbox" checked={Boolean(document.is_public)} disabled={pending} aria-describedby={`${inputId}-visibility-hint`}
              onChange={event => void changeVisibility(event.target.checked)} />
            {en ? "Visible to the public" : "Visível ao público"}
          </label>
          <p id={`${inputId}-visibility-hint`}>{en ? "Anyone can open this document without signing in." : "Qualquer pessoa pode abrir este documento sem entrar na conta."}</p>
          {visibilityError && <p role="alert">{en ? "Could not change visibility. Try again." : "Não foi possível alterar a visibilidade. Tente novamente."}</p>}
        </div>
      )}
      {(publish.isSuccess || saved) && !open && !editing && !removing && (
        <p className="staff-policy-saved" role="status">{saved === "removed" ? (en ? "Document removed." : "Documento removido.") : saved === "public" ? (en ? "Document is now public." : "Documento agora é público.") : saved === "private" ? (en ? "Document is no longer public." : "Documento não é mais público.") : saved === "updated" ? (en ? "Title updated." : "Título atualizado.") : (en ? "Document published." : "Documento publicado.")}</p>
      )}
      {editing && <form className="staff-policy-upload" onSubmit={event => { event.preventDefault(); void changeDocument("rename"); }}>
        <label htmlFor={`${inputId}-edit`}>{en ? "Document title" : "Título do documento"}</label>
        <input id={`${inputId}-edit`} ref={editInput} required maxLength={200} value={title} disabled={pending} onChange={event => setTitle(event.target.value)} />
        <div className="staff-policy-actions"><button type="submit" disabled={pending || !title.trim()}>{en ? "Save" : "Salvar"}</button>
          <button type="button" disabled={pending} onClick={() => { setEditing(false); setManagementError(false); editToggle.current?.focus(); }}>{en ? "Cancel" : "Cancelar"}</button></div>
      </form>}
      {removing && <div className="staff-policy-upload"><p>{en ? "Remove this document? Earlier policy acceptances are retained." : "Remover este documento? Aceites anteriores das políticas serão mantidos."}</p>
        <div className="staff-policy-actions"><button type="button" disabled={pending} onClick={() => void changeDocument("remove")}>{en ? "Confirm removal" : "Confirmar remoção"}</button>
          <button type="button" disabled={pending} onClick={() => { setRemoving(false); setManagementError(false); removeToggle.current?.focus(); }}>{en ? "Cancel" : "Cancelar"}</button></div></div>}
      {managementError && <p role="alert">{en ? "Could not change the document. Try again." : "Não foi possível alterar o documento. Tente novamente."}</p>}
      {manage.isPending && !open && <p role="status">{en ? "Saving document..." : "Salvando documento..."}</p>}
      <div id={`${inputId}-form`} hidden={!open}>
        {open && (
          <form className="staff-policy-upload" onSubmit={submit}>
            {!purpose && !document && (
              <>
                <label htmlFor={`${inputId}-document-title`}>{en ? "Document title" : "Título do documento"}</label>
                <input id={`${inputId}-document-title`} type="text" required maxLength={200} ref={titleInput}
                  value={title} onChange={event => setTitle(event.target.value)} disabled={publish.isPending} />
              </>
            )}
            <label htmlFor={inputId}>{en ? "File" : "Arquivo"}</label>
            <input id={inputId} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              ref={fileInput}
              aria-describedby={`${inputId}-hint`} disabled={pending}
              onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(null); }} />
            <p id={`${inputId}-hint`}>PDF, JPEG {en ? "or" : "ou"} PNG · {en ? "up to" : "até"} 10 MiB</p>
            {error && <p role="alert">{errors[error]}</p>}
            {pending && <p role="status">{en ? "Publishing document..." : "Publicando documento..."}</p>}
            <div className="staff-policy-actions">
              <button type="submit" className="staff-primary-button" disabled={!file || pending || (!purpose && !document && !title.trim())}>
                {purpose || document ? (en ? "Publish document" : "Publicar documento") : (en ? "Add file" : "Adicionar arquivo")}
              </button>
              <button type="button" onClick={closeForm} disabled={pending}>{en ? "Cancel" : "Cancelar"}</button>
            </div>
          </form>
        )}
      </div>
      {children}
    </section>
  );
}

export function StaffTournamentDocuments(props: Props) {
  const { userId, tournamentId, language } = props;
  const en = language === "en";
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [removedAdditional, setRemovedAdditional] = useState(false);
  const query = useStaffPolicyDocuments(userId, tournamentId);
  const additional = useAdditionalTournamentDocuments(userId, tournamentId);
  return (
    <section className="review-card staff-tournament-documents" aria-labelledby={titleId}>
      <h2 id={titleId} ref={heading} tabIndex={-1}>{appCopy(language, "Documentos do torneio")}</h2>
      {removedAdditional && <p role="status">{en ? "Document removed." : "Documento removido."}</p>}
      <h3 className="staff-registration-documents-title">{en ? "Registration documents" : "Documentos da inscrição"}</h3>
      <p>{en ? "Athletes review these files before accepting the terms. Earlier acceptances keep their recorded versions."
        : "Atletas consultam estes arquivos antes do aceite. Aceites anteriores mantêm as versões registradas."}</p>
      {query.isPending && <p role="status">{en ? "Loading documents..." : "Carregando documentos..."}</p>}
      {query.isError && <p role="alert">{en ? "Could not load documents." : "Não foi possível carregar os documentos."}
        {" "}<button type="button" onClick={() => void query.refetch()}>{appCopy(language, "Tentar novamente")}</button></p>}
      {query.data && tournamentPolicies.map(([purpose, key]) => (
        <StaffDocumentUpload key={purpose} {...props} purpose={purpose} label={appCopy(language, key)} document={query.data[purpose]} />
      ))}
      <StaffDocumentUpload {...props} label={en ? "Additional documents" : "Documentos adicionais"}>
        {additional.isPending && <p role="status">{en ? "Loading additional documents..." : "Carregando documentos adicionais..."}</p>}
        {additional.isError && <p role="alert">{en ? "Could not load additional documents." : "Não foi possível carregar os documentos adicionais."}
          {" "}<button type="button" onClick={() => void additional.refetch()}>{appCopy(language, "Tentar novamente")}</button></p>}
        {additional.data?.length === 0 && <p>{en ? "No documents added." : "Nenhum documento adicionado."}</p>}
        {Boolean(additional.data?.length) && (
          <ul className="staff-additional-documents">
            {additional.data?.map(document => (
              <li key={document.document_id}><StaffDocumentUpload {...props} label={document.title} document={document} onRemoved={() => { setRemovedAdditional(true); heading.current?.focus(); }} /></li>
            ))}
          </ul>
        )}
      </StaffDocumentUpload>
    </section>
  );
}
