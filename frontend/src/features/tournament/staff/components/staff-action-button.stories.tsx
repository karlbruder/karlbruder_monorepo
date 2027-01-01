import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { StaffActionButton } from "@/features/tournament/staff/components/staff-action-button";

const meta = {
  title: "Tournament staff/Action button",
  component: StaffActionButton,
  parameters: { docs: { description: { component: "Neutral staff queue action. Use a native button for an action and provide a translated label. Primary search and navigation links retain their own treatments. KBUI-009 and KBUI-041 apply." } } },
  args: { type: "button", children: "" },
  render: args => <LocalizedButton {...args} />,
} satisfies Meta<typeof StaffActionButton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };

function LocalizedButton(args: ComponentProps<typeof StaffActionButton>) {
  const { t } = useTranslation("common");
  return <StaffActionButton {...args}>{t("refreshQueue")}</StaffActionButton>;
}
