import { useTranslation } from "react-i18next";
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
import type { DocumentPurpose } from "@/features/tournament/api/tournaments";
import { TournamentDocumentButton } from "@/features/tournament/components/tournament-document-button";
import { tournamentPolicies } from "@/features/tournament/utils/tournament-policies";

import "./staff-bracket-settings.css";

type Props = {
  userId: string;
  tournamentId: number;
};

type DocumentUploadProps = Props & {
  purpose?: DocumentPurpose;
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
  requiredMime?: "image" | "application/pdf";
};

const maxBytes = 10 * 1024 * 1024;

function StaffDocumentUpload({
  userId,
  tournamentId,
  purpose,
  label,
  document,
  children,
  onRemoved,
  fixedTitle,
  requiredMime,
}: DocumentUploadProps) {
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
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
  const needsTitle = !purpose && !document && !fixedTitle;
  const mimeLabel = requiredMime === "image"
    ? t("pngOrJpeg")
    : "PDF";
  const acceptedFiles =
    requiredMime === "image"
      ? ".png,.jpg,.jpeg,image/png,image/jpeg"
      : requiredMime === "application/pdf"
        ? ".pdf,application/pdf"
        : ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

  const action = document
    ? tCommon("replace")
    : purpose
      ? tCommon("uploadFile")
      : t("addDocument");

  const errors = {
    empty: t("chooseFileWithContent"),
    large: t("chooseFileUpTo10Mib"),
    type: requiredMime
      ? t("chooseMimeFile", { mime: mimeLabel })
      : t("choosePdfJpegOrPng"),
    name: t("fileNameTooLong"),
    publish: t("couldNotPublishFile"),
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
    if (
      requiredMime
      && !(
        requiredMime === "image"
          ? file.type === "image/png" || file.type === "image/jpeg"
          : file.type === requiredMime
      )
    ) return setError("type");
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
                <p>{document.title}</p>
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
              >
                {document.original_file_name} <span aria-hidden="true">↗</span>
              </TournamentDocumentButton>
            </>
          ) : (
            (purpose || fixedTitle) && (
              <p>{t("noFilePublished")}</p>
            )
          )}
        </div>

        <div className="staff-policy-actions">
          {document && (
            <>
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
                {t("editTitle")}
              </button>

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
                {tCommon("remove")}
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
            ? t("documentRemoved")
            : saved === "updated"
              ? t("titleUpdated")
              : t("documentPublished")}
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
            {t("documentTitle")}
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
              {tCommon("save")}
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
              {tCommon("cancel")}
            </button>
          </div>
        </form>
      )}

      {removing && (
        <div className="staff-policy-upload">
          <p>
            {t("removeDocumentConfirmation")}
          </p>

          <div className="staff-policy-actions">
            <button
              className="staff-document-danger"
              type="button"
              disabled={pending}
              onClick={() => void changeDocument("remove")}
            >
              {t("confirmRemoval")}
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
              {tCommon("cancel")}
            </button>
          </div>
        </div>
      )}

      {managementError && (
        <p role="alert">
          {t("couldNotChangeDocument")}
        </p>
      )}

      {manage.isPending && !open && (
        <p role="status">{t("savingDocument")}</p>
      )}

      <div id={`${inputId}-form`} hidden={!open}>
        {open && (
          <form className="staff-policy-upload" onSubmit={submit}>
            {needsTitle && (
              <>
                <label htmlFor={`${inputId}-document-title`}>
                  {t("documentTitle")}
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

            <label htmlFor={inputId}>{tCommon("file")}</label>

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
              {requiredMime ? mimeLabel : t("pdfJpegOrPng")}
              {" · "}{t("upTo")} 10 MiB
            </p>

            {error && <p role="alert">{errors[error]}</p>}

            {pending && (
              <p role="status">
                {t("publishingDocument")}
              </p>
            )}

            <div className="staff-policy-actions">
              <button
                type="submit"
                className="staff-primary-button"
                disabled={!file || pending || (needsTitle && !title.trim())}
              >
                {purpose || document
                  ? t("publishDocument")
                  : t("addFile")}
              </button>

              <button type="button" onClick={closeForm} disabled={pending}>
                {tCommon("cancel")}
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
  const { userId, tournamentId } = props;
  const { t } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [removedAdditional, setRemovedAdditional] = useState(false);
  const query = useStaffPolicyDocuments(userId, tournamentId);
  const additional = useAdditionalTournamentDocuments(userId, tournamentId);

  const policyDocuments = query.data;
  const additionalDocuments = additional.data ?? [];

  return (
    <section
      className="review-card staff-tournament-documents staff-bracket-documents"
      aria-labelledby={titleId}
    >
      <h2 id={titleId} ref={heading} tabIndex={-1}>
        {tCommon("tournamentDocuments")}
      </h2>

      {removedAdditional && (
        <p role="status">{t("documentRemoved")}</p>
      )}

      <h3 className="staff-registration-documents-title">
        {t("registrationDocuments")}
      </h3>

      <p>
        {t("registrationDocumentsHelp")}
      </p>

      {query.isPending && (
        <p role="status">{t("loadingDocuments")}</p>
      )}

      {query.isError && (
        <p role="alert">
          {t("couldNotLoadDocuments")}
          {" "}
          <button type="button" onClick={() => void query.refetch()}>
            {tCommon("retry")}
          </button>
        </p>
      )}

      {policyDocuments && tournamentPolicies.map(([purpose, key]) => (
        <StaffDocumentUpload
          key={purpose}
          {...props}
          purpose={purpose}
          label={tCommon(key)}
          document={policyDocuments[purpose]}
        />
      ))}

      {additional.isPending && (
        <p role="status">{t("loadingDocuments")}</p>
      )}

      {additional.isError && (
        <p role="alert">
          {tCommon("couldNotLoadAdditionalDocuments")}
          {" "}
          <button type="button" onClick={() => void additional.refetch()}>
            {tCommon("retry")}
          </button>
        </p>
      )}

      <StaffDocumentUpload
        {...props}
        label={t("additionalDocuments")}
      >
        {additional.isSuccess && additionalDocuments.length === 0 && (
          <p>{t("noDocumentsAdded")}</p>
        )}

        {additionalDocuments.length > 0 && (
          <ul className="staff-additional-documents">
            {additionalDocuments.map((document) => (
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
      </StaffDocumentUpload>
    </section>
  );
}
