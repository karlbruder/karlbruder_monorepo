import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { StaffActionButton } from "@/features/tournament/staff/components/staff-action-button";

const meta = {
  title: "Tournament staff/Action button",
  component: StaffActionButton,
  parameters: { docs: { description: { component: "Staff queue actions in neutral and primary search treatments. Use a native button with a translated label. Navigation links retain their own semantics. KBUI-009 and KBUI-041 apply." } } },
  args: { type: "button", children: "" },
  render: args => <LocalizedButton {...args} />,
} satisfies Meta<typeof StaffActionButton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const PrimarySearch: Story = { args: { variant: "primary", type: "submit" } };
export const PrimarySearchDisabled: Story = { args: { variant: "primary", type: "submit", disabled: true } };

function LocalizedButton(args: ComponentProps<typeof StaffActionButton>) {
  const { t } = useTranslation("common");
  return <StaffActionButton {...args}>{t(args.variant === "primary" ? "search" : "refreshQueue")}</StaffActionButton>;
}
