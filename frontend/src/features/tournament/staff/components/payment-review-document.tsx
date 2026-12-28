import { useTranslation } from "react-i18next";
import { useLanguage } from "@/hooks/use-language";
import { useMutation } from "@tanstack/react-query";
import { getReviewDocument, PaymentReviewRequestError } from "@/features/tournament/staff/api/payment-reviews";
import type { ReviewDetail } from "@/features/tournament/api/schemas";

export function PaymentReviewDocument({ userId, number, document }: {
  userId: string; number: string; document: ReviewDetail["documents"][number];
}) {
  const { t } = useTranslation("common");
  const { locale } = useLanguage();
  const link = useMutation({ mutationFn: () => getReviewDocument(userId, number, document.id) });
  return <li>
    <strong>{document.original_file_name}</strong> · #{document.id}
    <p>{document.content_type} · {Math.ceil(document.size_bytes / 1024)} KB · {new Date(document.submitted_at).toLocaleString(locale)}</p>
    <button disabled={link.isPending} onClick={() => link.mutate()}>{t(link.isPending ? "preparingLink" : link.data ? "renewLink" : "openDocument")}</button>
    {link.isError && <p role="alert">{t(link.error instanceof PaymentReviewRequestError && link.error.status === 403 ? "staffAccessRequired" : "couldNotOpenDocument")}</p>}
    {link.data && !link.isError && !link.isPending && <a data-sentry-block href={link.data.download_url} target="_blank" rel="noopener noreferrer">{t("viewDocument")} · {document.original_file_name}</a>}
  </li>;
}
