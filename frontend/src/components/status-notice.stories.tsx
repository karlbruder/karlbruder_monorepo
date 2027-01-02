import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusNotice } from "@/components/status-notice";

const meta = {
  title: "Components/Status notice",
  component: StatusNotice,
  parameters: { docs: { description: { component: "Persistent account feedback. Use information, success or error to match the outcome. Error uses an alert and other variants use a status announcement. Include the outcome in text. KBUI feedback rules apply." } } },
  args: { variant: "success", children: null },
  render: args => <NoticeExample {...args} />,
} satisfies Meta<typeof StatusNotice>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Success: Story = {};
export const Information: Story = { args: { variant: "info" } };
export const Error: Story = { args: { variant: "error" } };

function NoticeExample(args: React.ComponentProps<typeof StatusNotice>) {
  const { t } = useTranslation("common");
  const [title, body] = args.variant === "success" ? ["sentVerificationInstructions", "emailActivationInstructions"] : args.variant === "info" ? ["sessionExpired", "signInToContinueWithTournament"] : ["serviceTemporarilyUnavailable", "unableToReachSignInService"];
  return <StatusNotice {...args}><strong>{t(title)}</strong><p>{t(body)}</p></StatusNotice>;
}
