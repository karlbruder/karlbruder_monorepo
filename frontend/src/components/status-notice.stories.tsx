import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusNotice } from "@/components/status-notice";

const meta = {
  title: "Components/Status notice",
  component: StatusNotice,
  parameters: { docs: { description: { component: "Persistent account feedback. Use information, success or error to match the outcome. Error uses an alert and other variants use a status announcement. Include the outcome in text. KBUI feedback rules apply." } } },
  args: { variant: "success", children: <><strong>Instructions sent</strong><p>Check your email for the next step.</p></> },
} satisfies Meta<typeof StatusNotice>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Success: Story = {};
export const Information: Story = { args: { variant: "info", children: <><strong>Session expired</strong><p>Sign in to continue.</p></> } };
export const Error: Story = { args: { variant: "error", children: <><strong>Service unavailable</strong><p>Try again later.</p></> } };
