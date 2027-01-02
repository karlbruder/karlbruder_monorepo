import type { ComponentPropsWithoutRef, ReactNode } from "react";
import "@/features/tournament/components/tournament-registration.css";

type Props = ComponentPropsWithoutRef<"select"> & {
  id: string;
  label: ReactNode;
  error?: ReactNode;
};

export function RegistrationSelect({ id, label, error, children, ...select }: Props) {
  const errorId = `${id}-error`;
  return <div className="registration-field">
    <label htmlFor={id}>{label}</label>
    <select {...select} id={id} aria-describedby={error ? errorId : select["aria-describedby"]}>{children}</select>
    {error && <span id={errorId} className="registration-field-error">{error}</span>}
  </div>;
}
