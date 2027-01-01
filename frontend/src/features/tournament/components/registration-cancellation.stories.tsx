import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationCancellation } from "@/features/tournament/components/registration-cancellation";
import { CatalogQueryProvider } from "@/testing/catalog-query-provider";
import "@/features/tournament/components/tournament-registration.css";

const meta = {
  title: "Tournament/Registration cancellation",
  component: RegistrationCancellation,
  parameters: { docs: { description: { component: "Cancellation entry and confirmation. The catalog uses synthetic state and blocks mutations. Registration and refund rules remain with the workflow." } } },
  decorators: [Story => <CatalogQueryProvider><Story /></CatalogQueryProvider>],
  args: { tournamentId: 1, registrationNumber: "T1-000001-1", userId: "catalog", registrationStatus: "confirmed", confirming: false, pendingUpload: false, onConfirmingChange: () => {}, onRefresh: async () => ({}) },
  render: args => <InteractiveCancellation {...args} />,
} satisfies Meta<typeof RegistrationCancellation>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Entry: Story = {};
export const Confirmation: Story = { args: { confirming: true } };
export const UploadPending: Story = { args: { pendingUpload: true } };

function InteractiveCancellation(args: ComponentProps<typeof RegistrationCancellation>) {
  const [confirming, setConfirming] = useState(args.confirming);
  return <RegistrationCancellation {...args} confirming={confirming} onConfirmingChange={setConfirming} />;
}
