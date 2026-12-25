import { useTranslation } from "react-i18next";
import { actionTimeLabel } from "@/features/brackets/utils/exchange-time";

export function ActionTime({ startedAt, occurredAt }: { startedAt?: string | null; occurredAt?: string | null }) {
  const { t: tr, i18n } = useTranslation("competition");
  return actionTimeLabel(startedAt, occurredAt, i18n.language) ?? <span className="bc-muted" title={tr("timeUnknown")}>—</span>;
}
