import { i18n, type AppLanguage } from "@/lib/i18n";
import { captureSessionScope } from "@/lib/session-scope";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  StaffTournamentError,
  useManageTournamentDocument,
  usePublishTournamentDocument,
  useStaffPolicyDocuments,
} from "@/features/tournament/api/staff-tournaments";
import { useAdditionalTournamentDocuments } from "@/features/tournament/api/use-additional-tournament-documents";
import type { PolicyPurpose } from "@/features/tournament/api/tournaments";
import { TournamentDocumentButton } from "@/features/tournament/components/tournament-document-button";
import { tournamentPolicies } from "@/features/tournament/utils/tournament-policies";

import "./staff-bracket-settings.css";

type Props = {
  userId: string;
  tournamentId: number;
  language: AppLanguage;
};

type DocumentUploadProps = Props & {
  purpose?: PolicyPurpose;
  label: string;
  document?: {
    id: number;
    document_id: number;
    title: string;
    original_file_name: string;
  };
  children?: ReactNode;
  onRemoved?: () => void;
  fixedTitle?: string;
  requiredMime?: "image/png" | "application/pdf";
};

const maxBytes = 10 * 1024 * 1024;

function StaffDocumentUpload({
  userId,
  tournamentId,
  language,
  purpose,
  label,
  document,
  children,
  onRemoved,
  fixedTitle,
  requiredMime,
}: DocumentUploadProps) {
  const inputId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const editToggle = useRef<HTMLButtonElement>(null);
  const removeToggle = useRef<HTMLButtonElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const restoreEditFocus = useRef(false);

  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [managementError, setManagementError] = useState(false);
  const [saved, setSaved] = useState<
    "published" | "updated" | "removed" | null
  >(null);
  const [error, setError] = useState<
    "empty" | "large" | "type" | "name" | "publish" | null
  >(null);

  const publish = usePublishTournamentDocument(userId, tournamentId, purpose);
  const manage = useManageTournamentDocument(
    userId,
    tournamentId,
    document?.document_id ?? 0,
  );
  const pending = publish.isPending || manage.isPending;
  const en = language === "en";
  const needsTitle = !purpose && !document && !fixedTitle;
  const mimeLabel = requiredMime === "image/png" ? "PNG" : "PDF";
  const acceptedFiles =
    requiredMime === "image/png"
      ? ".png,image/png"
      : requiredMime === "application/pdf"
        ? ".pdf,application/pdf"
        : ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

  const action = document
    ? en ? "Replace" : "Substituir"
    : purpose
      ? en ? "Upload file" : "Enviar arquivo"
      : en ? "Add document" : "Adicionar documento";

  const errors = {
    empty: en
      ? "Choose a file with content."
      : "Selecione um arquivo com conteúdo.",
    large: en
      ? "Choose a file up to 10 MiB."
      : "Escolha um arquivo de até 10 MiB.",
    type: requiredMime
      ? en
        ? `Choose a ${mimeLabel} file.`
        : `Escolha um arquivo ${mimeLabel}.`
      : en
        ? "Choose a PDF, JPEG, or PNG file."
        : "Escolha um arquivo PDF, JPEG ou PNG.",
    name: en
      ? "Use a file name with up to 255 characters."
      : "Use um nome de arquivo com até 255 caracteres.",
    publish: en
      ? "Could not publish the file. Try again."
      : "Não foi possível publicar o arquivo. Tente novamente.",
  };

  useEffect(() => {
    if (open) {
      (titleInput.current ?? fileInput.current)?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (editing) {
      editInput.current?.focus();
    }
  }, [editing]);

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

    if (pending || !file || (needsTitle && !title.trim())) return;
    if (!file.size) return setError("empty");
    if (requiredMime && file.type !== requiredMime) return setError("type");
    if (file.size > maxBytes) return setError("large");
    if ([...file.name].length > 255) return setError("name");

    setError(null);
    const scope = captureSessionScope();

    try {
      if (document) {
        await manage.mutateAsync({ action: "replace", file, purpose });
      } else {
        await publish.mutateAsync({
          file,
          title: purpose ? undefined : fixedTitle ?? title.trim(),
        });
      }

      if (scope.isCurrent()) {
        closeForm();
        setSaved("published");
      }
    } catch (caught) {
      if (!scope.isCurrent()) return;

      const status =
        caught instanceof StaffTournamentError ? caught.status : undefined;

      setError(status === 413 ? "large" : status === 415 ? "type" : "publish");
    }
  }

  async function changeDocument(action: "rename" | "remove") {
    if (pending || !document || (action === "rename" && !title.trim())) return;

    setManagementError(false);
    const scope = captureSessionScope();

    try {
      await manage.mutateAsync(
        action === "rename" ? { action, title } : { action },
      );

      if (!scope.isCurrent()) return;

      setEditing(false);
      setRemoving(false);
      setSaved(action === "rename" ? "updated" : "removed");

      if (action === "rename") {
        restoreEditFocus.current = true;
      } else if (onRemoved) {
        onRemoved();
      } else {
        toggle.current?.focus();
      }
    } catch {
      if (scope.isCurrent()) {
        setManagementError(true);
      }
    }
  }

  return (
    <section className="staff-policy-row" aria-labelledby={`${inputId}-title`}>
      <div className="staff-policy-heading">
        <div>
          <h3 id={`${inputId}-title`}>{label}</h3>

          {document ? (
            <>
              {purpose && (
                <p>
                  {purpose === "rules"
                    ? en ? "Ruleset" : "Regulamento técnico"
                    : document.title}
                </p>
              )}

              <TournamentDocumentButton
                key={document.id}
                label={
                  purpose
                    ? document.original_file_name
                    : `${document.title} · ${document.original_file_name}`
                }
                className="staff-policy-file"
                tournamentId={tournamentId}
                purpose={purpose}
                versionId={document.id}
                userId={userId}
                language={language}
              >
                {document.original_file_name} <span aria-hidden="true">↗</span>
              </TournamentDocumentButton>
            </>
          ) : (
            (purpose || fixedTitle) && (
              <p>{en ? "No file published." : "Nenhum arquivo publicado."}</p>
            )
          )}
        </div>

        <div className="staff-policy-actions">
          {document && (
            <>
              {/* {!fixedTitle && (
                <button
                  ref={editToggle}
                  type="button"
                  disabled={pending || open || removing}
                  onClick={() => {
                    setTitle(document.title);
                    setSaved(null);
                    setManagementError(false);
                    setEditing(true);
                  }}
                >
                  {en ? "Edit title" : "Editar título"}
                </button>
              )} */}

              <button
                className="staff-document-danger"
                ref={removeToggle}
                type="button"
                disabled={pending || open || editing}
                onClick={() => {
                  setSaved(null);
                  setManagementError(false);
                  setRemoving(true);
                }}
              >
                {en ? "Remove" : "Remover"}
              </button>
            </>
          )}

          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls={`${inputId}-form`}
            aria-disabled={pending || editing || removing}
            onClick={() => {
              if (pending || editing || removing) return;

              if (open) {
                closeForm();
              } else {
                publish.reset();
                setOpen(true);
              }
            }}
          >
            {action}
          </button>
        </div>
      </div>

      {(publish.isSuccess || saved) && !open && !editing && !removing && (
        <p className="staff-policy-saved" role="status">
          {saved === "removed"
            ? en ? "Document removed." : "Documento removido."
            : saved === "updated"
              ? en ? "Title updated." : "Título atualizado."
              : en ? "Document published." : "Documento publicado."}
        </p>
      )}

      {editing && (
        <form
          className="staff-policy-upload"
          onSubmit={(event) => {
            event.preventDefault();
            void changeDocument("rename");
          }}
        >
          <label htmlFor={`${inputId}-edit`}>
            {en ? "Document title" : "Título do documento"}
          </label>

          <input
            id={`${inputId}-edit`}
            ref={editInput}
            required
            maxLength={200}
            value={title}
            disabled={pending}
            onChange={(event) => setTitle(event.target.value)}
          />

          <div className="staff-policy-actions">
            <button
              type="submit"
              className="staff-primary-button"
              disabled={pending || !title.trim()}
            >
              {en ? "Save" : "Salvar"}
            </button>

            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setEditing(false);
                setManagementError(false);
                editToggle.current?.focus();
              }}
            >
              {en ? "Cancel" : "Cancelar"}
            </button>
          </div>
        </form>
      )}

      {removing && (
        <div className="staff-policy-upload">
          <p>
            {en
              ? "Remove this document? Earlier policy acceptances are retained."
              : "Remover este documento? Aceites anteriores das políticas serão mantidos."}
          </p>

          <div className="staff-policy-actions">
            <button
              className="staff-document-danger"
              type="button"
              disabled={pending}
              onClick={() => void changeDocument("remove")}
            >
              {en ? "Confirm removal" : "Confirmar remoção"}
            </button>

            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setRemoving(false);
                setManagementError(false);
                removeToggle.current?.focus();
              }}
            >
              {en ? "Cancel" : "Cancelar"}
            </button>
          </div>
        </div>
      )}

      {managementError && (
        <p role="alert">
          {en
            ? "Could not change the document. Try again."
            : "Não foi possível alterar o documento. Tente novamente."}
        </p>
      )}

      {manage.isPending && !open && (
        <p role="status">{en ? "Saving document..." : "Salvando documento..."}</p>
      )}

      <div id={`${inputId}-form`} hidden={!open}>
        {open && (
          <form className="staff-policy-upload" onSubmit={submit}>
            {needsTitle && (
              <>
                <label htmlFor={`${inputId}-document-title`}>
                  {en ? "Document title" : "Título do documento"}
                </label>

                <input
                  id={`${inputId}-document-title`}
                  type="text"
                  required
                  maxLength={200}
                  ref={titleInput}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  disabled={publish.isPending}
                />
              </>
            )}

            <label htmlFor={inputId}>{en ? "File" : "Arquivo"}</label>

            <input
              id={inputId}
              type="file"
              accept={acceptedFiles}
              ref={fileInput}
              aria-describedby={`${inputId}-hint`}
              disabled={pending}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError(null);
              }}
            />

            <p id={`${inputId}-hint`}>
              {requiredMime ? mimeLabel : en ? "PDF, JPEG or PNG" : "PDF, JPEG ou PNG"}
              {" · "}{en ? "up to" : "até"} 10 MiB
            </p>

            {error && <p role="alert">{errors[error]}</p>}

            {pending && (
              <p role="status">
                {en ? "Publishing document..." : "Publicando documento..."}
              </p>
            )}

            <div className="staff-policy-actions">
              <button
                type="submit"
                className="staff-primary-button"
                disabled={!file || pending || (needsTitle && !title.trim())}
              >
                {purpose || document
                  ? en ? "Publish document" : "Publicar documento"
                  : en ? "Add file" : "Adicionar arquivo"}
              </button>

              <button type="button" onClick={closeForm} disabled={pending}>
                {en ? "Cancel" : "Cancelar"}
              </button>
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

  const slots = [
    {
      title: "Capa do torneio",
      label: en ? "Tournament cover" : "Capa do torneio",
      mime: "image/png",
    },
    {
      title: "Cronograma",
      label: en ? "Schedule" : "Cronograma",
      mime: "image/png",
    },
    {
      title: "Requisitos de equipamento",
      label: en ? "Gear requirements" : "Requisitos de equipamento",
      mime: "application/pdf",
    },
    {
      title: "Termos e condições do torneio",
      label: en ? "Tournament terms" : "Termos e condições do torneio",
      mime: "application/pdf",
    },
    {
      title: "Manual do visitante da cidade",
      label: en ? "City visitor guide" : "Manual do visitante da cidade",
      mime: "application/pdf",
    },
  ] as const;

  const matches = (title: string) =>
    (additional.data ?? []).filter((doc) => doc.title === title);

  const otherDocuments = (additional.data ?? []).filter(
    (doc) => !slots.some(
      (slot) => slot.title === doc.title && matches(slot.title).length === 1,
    ),
  );

  const policyDocuments = query.data;

  return (
    <section
      className="review-card staff-tournament-documents staff-bracket-documents"
      aria-labelledby={titleId}
    >
      <h2 id={titleId} ref={heading} tabIndex={-1}>
        {en ? "Visual identity and documents" : "Identidade visual e documentação"}
      </h2>

      {removedAdditional && (
        <p role="status">{en ? "Document removed." : "Documento removido."}</p>
      )}

      <h3 className="staff-registration-documents-title">
        {en ? "Registration documents" : "Documentos da inscrição"}
      </h3>

      <p>
        {en
          ? "Athletes review these files before accepting the terms. Earlier acceptances keep their recorded versions."
          : "Atletas consultam estes arquivos antes do aceite. Aceites anteriores mantêm as versões registradas."}
      </p>

      {query.isPending && (
        <p role="status">{en ? "Loading documents..." : "Carregando documentos..."}</p>
      )}

      {query.isError && (
        <p role="alert">
          {en ? "Could not load documents." : "Não foi possível carregar os documentos."}
          {" "}
          <button type="button" onClick={() => void query.refetch()}>
            {i18n.t("retry", { lng: language, ns: "common" })}
          </button>
        </p>
      )}

      {/* Hide only the cancellation policy upload in this form. */}
      {policyDocuments && tournamentPolicies
        .filter(([purpose]) => purpose !== "cancellation_policy")
        .map(([purpose, key]) => (
          <StaffDocumentUpload
            key={purpose}
            {...props}
            purpose={purpose}
            label={
              purpose === "rules"
                ? en ? "Ruleset" : "Regulamento técnico"
                : i18n.t(key, { lng: language, ns: "common" })
            }
            requiredMime={purpose === "rules" ? "application/pdf" : undefined}
            document={policyDocuments[purpose]}
          />
        ))}

      {additional.isPending && (
        <p role="status">{en ? "Loading documents..." : "Carregando documentos..."}</p>
      )}

      {additional.isError && (
        <p role="alert">
          {en
            ? "Could not load additional documents."
            : "Não foi possível carregar os documentos adicionais."}
          {" "}
          <button type="button" onClick={() => void additional.refetch()}>
            {i18n.t("retry", { lng: language, ns: "common" })}
          </button>
        </p>
      )}

      {additional.isSuccess && slots.map((slot) => {
        const found = matches(slot.title);

        if (found.length > 1) {
          return (
            <p key={slot.title} role="alert">
              {slot.label}: {en
                ? "Duplicate titles. Rename or remove duplicates below before adding another file."
                : "Há documentos com títulos duplicados. Renomeie ou remova as duplicatas abaixo antes de enviar outro arquivo."}
            </p>
          );
        }

        return (
          <StaffDocumentUpload
            key={slot.title}
            {...props}
            label={slot.label}
            fixedTitle={slot.title}
            requiredMime={slot.mime}
            document={found[0]}
          />
        );
      })}

      {/* <StaffDocumentUpload
        {...props}
        label={en ? "Additional documents" : "Documentos adicionais"}
      >
        {additional.isSuccess && otherDocuments.length === 0 && (
          <p>{en ? "No other documents added." : "Nenhum outro documento adicionado."}</p>
        )}

        {otherDocuments.length > 0 && (
          <ul className="staff-additional-documents">
            {otherDocuments.map((document) => (
              <li key={document.document_id}>
                <StaffDocumentUpload
                  {...props}
                  label={document.title}
                  document={document}
                  onRemoved={() => {
                    setRemovedAdditional(true);
                    heading.current?.focus();
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </StaffDocumentUpload> */}
    </section>
  );
}
