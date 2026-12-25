import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActionTime } from "@/features/brackets/components/action-time";
import { instantAtOffset, offsetSeconds } from "@/features/brackets/utils/exchange-time";

export function OffsetTimeInput({ label, startedAt, occurredAt, disabled, onChange }: {
  label: string;
  startedAt?: string | null;
  occurredAt?: string | null;
  disabled: boolean;
  onChange: (occurredAt: string | null) => void;
}) {
  const { t: tr } = useTranslation("competition");
  const committed = startedAt && occurredAt ? String(offsetSeconds(startedAt, occurredAt)) : "";
  const [edit, setEdit] = useState<{ base: string; text: string } | null>(null);
  if (!startedAt) {
    return <span className="bc-time-readonly"><span>{tr("timeS")}</span> <ActionTime occurredAt={occurredAt} /></span>;
  }
  const shown = edit && edit.base === committed ? edit.text : committed;
  return <label className="bc-time-field"><span>{tr("timeS")}</span>
    <input
      type="text"
      inputMode="numeric"
      pattern="-?[0-9]*"
      aria-label={label}
      placeholder="—"
      disabled={disabled}
      value={shown}
      onChange={event => {
        const text = event.target.value.trim();
        setEdit({ base: committed, text });
        if (text === committed) return;
        if (text === "") {
          onChange(null);
          return;
        }
        if (!/^-?\d+$/.test(text)) return;
        const instant = instantAtOffset(startedAt, Number(text));
        if (instant) onChange(instant);
      }}
      onBlur={() => setEdit(null)}
    />
  </label>;
}
