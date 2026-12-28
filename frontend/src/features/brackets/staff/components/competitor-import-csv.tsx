import { useTranslation } from "react-i18next";
import type { RefObject } from "react";
import type { CsvCompetitor } from "@/features/brackets/staff/utils/competitor-csv";

export function CompetitorImportCsv({
  csvInput,
  csvRows,
  csvError,
  fileName,
  reading,
  disabled,
  ready,
  onFile,
  onImport,
}: {
  csvInput: RefObject<HTMLInputElement | null>;
  csvRows: CsvCompetitor[];
  csvError: string;
  fileName: string;
  reading: boolean;
  disabled: boolean;
  ready: boolean;
  onFile: (file: File | undefined) => void;
  onImport: () => void;
}) {
  const { t } = useTranslation("bracket");

  return (
    <div className="bc-import-body">
      <label>{t("csvFile")}
        <input ref={csvInput} type="file" accept=".csv,text/csv" disabled={disabled || reading}
          onChange={event => onFile(event.target.files?.[0])} />
      </label>
      <p className="bc-muted">{t("csvColumnsHelp")}</p>
      {reading && <p role="status">{t("readingFile")}</p>}
      {csvError && <p className="bc-error" role="alert">{csvError}</p>}
      {csvRows.length > 0 && (
        <>
          <h4>{t("preview")}: {fileName} ({csvRows.length} {t("competitors")})</h4>
          <div className="bc-import-preview bc-table-wrap">
            <table>
              <thead><tr><th scope="col">{t("name")}</th><th scope="col">{t("club")}</th><th scope="col">{t("yearsOfPractice")}</th></tr></thead>
              <tbody>{csvRows.map((row, index) => (
                <tr key={index}><td>{row.name}</td><td>{row.club}</td><td>{row.experience ?? "—"}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
      <div className="bc-import-actions">
        <button type="button" className="bc-primary" disabled={!ready || reading || !csvRows.length}
          onClick={onImport}>
          {t("importCsv")} ({csvRows.length})
        </button>
      </div>
    </div>
  );
}
