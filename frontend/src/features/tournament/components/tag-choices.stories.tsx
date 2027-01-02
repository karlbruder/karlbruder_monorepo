import { useTranslation } from "react-i18next";
import { useState } from "react";
import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { TagChoices } from "@/features/tournament/components/tag-choices";

const meta = {
  title: "Tournament/Tag choices",
  component: TagChoices,
  parameters: { docs: { description: { component: "Feature-owned checkbox group for applicable tournament tags. The fieldset and legend name the group. The tournament supplies eligibility descriptions. KBUI-028 applies." } } },
  args: { tags: [
    { id: 1, tournament_id: 1, name: "Iniciante", eligibility_description: "Para atletas em sua primeira temporada." },
    { id: 2, tournament_id: 1, name: "Exemplo com um nome mais longo", eligibility_description: "Descrição sintética de elegibilidade." },
  ], selected: [], hint: "", onChange: () => {} },
  render: args => <InteractiveChoices {...args} />,
} satisfies Meta<typeof TagChoices>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Available: Story = {};
export const Disabled: Story = { args: { disabled: true } };
function InteractiveChoices(args: ComponentProps<typeof TagChoices>) {
  const [selected, setSelected] = useState(args.selected);
  const { t } = useTranslation("common");
  return <TagChoices {...args} hint={t("eligibilityReviewNotice")} selected={selected} onChange={setSelected} />;
}
