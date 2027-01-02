import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { RegistrationDetailsForm } from "@/features/tournament/components/registration-details-form";
import { catalogOwnerRegistration } from "@/testing/catalog-registration-data";
import { submitCatalogForm } from "@/testing/catalog-story-play";
import "@/features/tournament/components/tournament-registration.css";

const meta = {
  title: "Tournament/Registration details form",
  component: RegistrationDetailsForm,
  parameters: { docs: { description: { component: "Owner correction of registration details. Catalog saves stay isolated and use synthetic records. KBUI-028 applies." } } },
  args: { registration: catalogOwnerRegistration, tournamentId: 1, userId: "catalog", onSaved: () => {} },
} satisfies Meta<typeof RegistrationDetailsForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Saved: Story = {
  play: async ({ canvasElement }) => {
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='status']")).toBeTruthy());
  },
};
export const Error: Story = {
  args: { userId: "catalog-error" },
  play: async ({ canvasElement }) => {
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='alert']")).toBeTruthy());
  },
};
export const Pending: Story = {
  args: { userId: "catalog-loading" },
  play: async ({ canvasElement }) => {
    submitCatalogForm(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("button[type='submit']")).toBeDisabled());
  },
};
