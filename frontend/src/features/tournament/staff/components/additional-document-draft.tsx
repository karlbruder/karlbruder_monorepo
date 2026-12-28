import { useTranslation } from "react-i18next";
import type { AdditionalDocumentDraft } from "@/features/tournament/staff/types/tournament-draft";
import { DraftDocumentRow } from "@/features/tournament/staff/components/draft-document-row";
import { StaffPolicyRow } from "@/features/tournament/staff/components/staff-policy-row";

export function AdditionalDocumentDraftPanel({
  documents,
  open,
  title,
  file,
  onOpenChange,
  onTitleChange,
  onFileChange,
  onAdd,
  onReplace,
  onRemove,
}: {
  documents: AdditionalDocumentDraft[];
  open: boolean;
  title: string;
  file?: File;
  onOpenChange: (open: boolean) => void;
  onTitleChange: (title: string) => void;
  onFileChange: (file: File | undefined) => void;
  onAdd: () => void;
  onReplace: (document: AdditionalDocumentDraft, file: File) => void;
  onRemove: (document: AdditionalDocumentDraft) => void;
}) {
  const { t: tStaff } = useTranslation("staffTournament");
  const { t: tCommon } = useTranslation("common");

  return (
    <StaffPolicyRow
      label={tStaff("additionalDocuments")}
      summary={documents.length === 0 ? <p>{tStaff("noDocumentsAdded")}</p> : undefined}
      actions={<button type="button" onClick={() => onOpenChange(!open)}>{tStaff("addDocument")}</button>}
    >
      {open && (
        <div className="staff-policy-upload">
          <label>
            {tStaff("documentTitle")}
            <input type="text" required maxLength={200} value={title} onChange={event => onTitleChange(event.target.value)} />
          </label>
          <label>
            {tCommon("file")}
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={event => onFileChange(event.target.files?.[0])}
            />
          </label>
          <p>{tStaff("pdfJpegOrPng")} · {tStaff("upTo")} 10 MiB</p>
          <div className="staff-policy-actions">
            <button type="button" className="staff-primary-button" disabled={!title.trim() || !file} onClick={onAdd}>{tStaff("addFile")}</button>
            <button type="button" onClick={() => { onOpenChange(false); onTitleChange(""); onFileChange(undefined); }}>{tCommon("cancel")}</button>
          </div>
        </div>
      )}
      {documents.map(document => (
        <DraftDocumentRow
          key={`${document.title}-${document.file.name}`}
          label={document.title}
          file={document.file}
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          hint={`${tStaff("pdfJpegOrPng")} · ${tStaff("upTo")} 10 MiB`}
          emptyLabel={tStaff("noFilePublished")}
          actionLabel={tCommon("replace")}
          replaceLabel={tCommon("replace")}
          onSelect={nextFile => {
            if (!nextFile) return;
            onReplace(document, nextFile);
          }}
          onRemove={() => onRemove(document)}
          confirmLabel={tStaff("publishDocument")}
          cancelLabel={tCommon("cancel")}
          fileLabel={tCommon("file")}
          removeLabel={tCommon("remove")}
        />
      ))}
    </StaffPolicyRow>
  );
}
