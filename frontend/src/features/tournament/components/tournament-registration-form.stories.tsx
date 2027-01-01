import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import TournamentRegistrationForm from "@/features/tournament/components/tournament-registration-form";
import { CatalogQueryProvider } from "@/testing/catalog-query-provider";
import { catalogTournament, catalogUser } from "@/testing/catalog-notice-data";
import { submitCatalogForm } from "@/testing/catalog-story-play";
import "@/features/tournament/components/tournament-registration.css";

const meta = {
  title: "Tournament/Registration form",
  component: TournamentRegistrationForm,
  parameters: { docs: { description: { component: "Tournament registration with synthetic products and isolated requests. The workflow owns eligibility, declarations and submission. REG-010 and KBUI-028 apply." } } },
  decorators: [Story => <CatalogQueryProvider><Story /></CatalogQueryProvider>],
  args: { tournament: catalogTournament, user: catalogUser },
} satisfies Meta<typeof TournamentRegistrationForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Loading: Story = { args: { user: { ...catalogUser, id: "catalog-loading" } } };
export const LoadError: Story = { args: { user: { ...catalogUser, id: "catalog-error" } } };
export const Invalid: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector(".registration-form")).toBeTruthy());
    submitCatalogForm(canvasElement, ".registration-form");
    await waitFor(() => expect(canvasElement.querySelector(".registration-error-summary")).toBeTruthy());
  },
};
