import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { StaffBracketSettings, emptyBracketSettings, type BracketSettings } from "@/features/tournament/components/staff-bracket-settings";

it("configures a positive match duration for an existing tournament modality", () => {
  function Settings() {
    const [settings, setSettings] = useState<BracketSettings>({ ...emptyBracketSettings(), modalities: [{ modality: "longsword", points: { limbs: 1, torso: 3, head: 3 } }] });
    return <StaffBracketSettings value={settings} onChange={setSettings} language="pt" disabled={false} />;
  }
  render(<Settings />);
  const input = screen.getByLabelText("Duração da luta (segundos)");
  expect(input).toHaveValue(180);
  fireEvent.change(input, { target: { value: "240" } });
  expect(input).toHaveValue(240);
  fireEvent.change(input, { target: { value: "0" } });
  expect(screen.getByRole("alert")).toHaveTextContent("inteira e positiva");
});
