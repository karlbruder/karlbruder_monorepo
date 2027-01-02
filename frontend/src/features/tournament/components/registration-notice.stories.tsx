import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationNotice } from "@/features/tournament/components/registration-notice";

const meta = {
  title: "Tournament/Registration notice",
  component: RegistrationNotice,
  parameters: { docs: { description: { component: "Registration feedback and explanations. Choose the existing semantic role and element for the message. The workflow determines whether participation is confirmed. KBUI-031 and KBUI-033 apply." } } },
  args: { children: "" },
  render: args => <LocalizedNotice {...args} />,
} satisfies Meta<typeof RegistrationNotice>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Information: Story = { args: { role: "status" } };
export const Success: Story = { args: { variant: "success", role: "status" } };
export const Error: Story = { args: { variant: "error", role: "alert" } };
export const Waitlist: Story = { args: { variant: "waitlist", role: "status" } };
export const Explanation: Story = { args: { as: "div" }, render: () => <WaitlistExplanation /> };

function LocalizedNotice(args: ComponentProps<typeof RegistrationNotice>) {
  const { t } = useTranslation("common");
  const key = args.variant === "success" ? "yourParticipationIsConfirmed" : args.variant === "error" ? "couldNotLoadOptions" : args.variant === "waitlist" ? "waitlistPaymentNotice" : "competitorSeatsFullWaitlistNotice";
  return <RegistrationNotice {...args}>{t(key)}</RegistrationNotice>;
}
function WaitlistExplanation() {
  const { t } = useTranslation("registration");
  return <RegistrationNotice as="div"><strong>{t("noAutomaticPromotion")}</strong><p>{t("freeSeatDoesNotChangeRegistration")}</p></RegistrationNotice>;
}
