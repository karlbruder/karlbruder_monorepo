import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import PasswordRecoveryForm from "@/features/auth/components/password-recovery-form";
import { CatalogAccountForm } from "@/testing/catalog-account-frame";
import { prepareCatalogAuthOutcome, type CatalogAuthOutcome } from "@/testing/catalog-auth-api";
import { fillCatalogInput, submitCatalogForm } from "@/testing/catalog-story-play";

function withCatalogAuth(outcome: CatalogAuthOutcome) {
  return function CatalogAuthDecorator(Story: () => React.ReactNode) {
    prepareCatalogAuthOutcome(outcome);
    return <CatalogAccountForm><Story /></CatalogAccountForm>;
  };
}

async function submitRecovery(canvasElement: HTMLElement) {
  fillCatalogInput(canvasElement, "recover-email", "athlete@example.test");
  submitCatalogForm(canvasElement);
}

const meta = {
  title: "Auth/Password recovery form",
  component: PasswordRecoveryForm,
  parameters: { docs: { description: { component: "Password recovery request. Success replaces the form with a status notice. Catalog requests stay isolated from hosted authentication. KBUI-028 and KBUI-031 apply." } } },
  args: { returnTo: "/account/sign-in" },
  decorators: [withCatalogAuth("success")],
} satisfies Meta<typeof PasswordRecoveryForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Success: Story = {
  play: async ({ canvasElement }) => {
    submitRecovery(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='status']")).toBeTruthy());
  },
};
export const Unavailable: Story = {
  decorators: [withCatalogAuth("unavailable")],
  play: async ({ canvasElement }) => {
    submitRecovery(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("[role='alert']")).toBeTruthy());
  },
};
export const Pending: Story = {
  decorators: [withCatalogAuth("pending")],
  play: async ({ canvasElement }) => {
    submitRecovery(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector("button[type='submit']")).toBeDisabled());
  },
};
