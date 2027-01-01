import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationStatus } from "@/features/tournament/components/registration-status";

const meta = {
  title: "Tournament/Registration status",
  component: RegistrationStatus,
  parameters: { docs: { description: { component: "Localized registration status supplied by the application. Unknown values display an unavailable label. Use the actual domain state and do not equate a waitlist with confirmation. KBUI-032 and KBUI-033 apply." } } },
  args: { status: "awaiting_payment" },
} satisfies Meta<typeof RegistrationStatus>;
export default meta;
type Story = StoryObj<typeof meta>;
export const AwaitingPayment: Story = {};
export const AwaitingReview: Story = { args: { status: "awaiting_payment_confirmation" } };
export const Confirmed: Story = { args: { status: "confirmed" } };
export const Waitlist: Story = { args: { status: "waitlist" } };
export const Cancelled: Story = { args: { status: "cancelled" } };
export const Unknown: Story = { args: { status: "unknown" } };
