import { useTranslation } from "react-i18next";
import { useId, useRef, useState } from "react";
import { useStaffPolicyDocuments } from "@/features/tournament/staff/hooks/use-staff-tournament-documents";
import { useAdditionalTournamentDocuments } from "@/features/tournament/hooks/use-additional-tournament-documents";
import { StaffDocumentUpload } from "@/features/tournament/staff/components/staff-document-upload";
import { tournamentPolicies } from "@/features/tournament/utils/tournament-policies";

import "@/features/tournament/staff/components/staff-bracket-settings.css";
import "@/features/tournament/components/tournament-documents.css";

type Props = {
  userId: string;
  tournamentId: number;
};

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
