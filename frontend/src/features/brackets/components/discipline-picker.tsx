import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Discipline } from "@/features/brackets/api/schemas";
import { disciplineLabels } from "@/features/brackets/utils/bracket-view";

export function DisciplinePicker({ disciplines, current, onChange, children }: {
  disciplines: Discipline[];
  current: string;
  onChange: (discipline: string) => void;
  children?: ReactNode;
}) {
  const { t: tr } = useTranslation("bracket");
  return <div className="bc-discipline">
    <label>
      <span>{tr("discipline")}</span>
      <select value={current} onChange={event => onChange(event.target.value)}>
        {disciplines.map(discipline => <option value={discipline.discipline} key={discipline.discipline}>{(disciplineLabels[discipline.discipline] ? tr(disciplineLabels[discipline.discipline]) : discipline.discipline)}</option>)}
      </select>
    </label>
    {children}
  </div>;
}
