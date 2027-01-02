import type { Meta, StoryObj } from "@storybook/react-vite";
import { AuthStatusNotice } from "@/features/auth/components/auth-status-notice";
import { CatalogAccountForm } from "@/testing/catalog-account-frame";

const meta = {
  title: "Auth/Status notice",
  component: AuthStatusNotice,
  parameters: { docs: { description: { component: "Account session and service feedback. Expired uses an informational status. Unavailable uses an error alert. KBUI-031 applies." } } },
  args: { kind: "expired" },
  decorators: [Story => <CatalogAccountForm><Story /></CatalogAccountForm>],
} satisfies Meta<typeof AuthStatusNotice>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Expired: Story = {};
export const Unavailable: Story = { args: { kind: "unavailable" } };
