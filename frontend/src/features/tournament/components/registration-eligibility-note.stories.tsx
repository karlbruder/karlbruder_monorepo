import type { Meta, StoryObj } from "@storybook/react-vite";
import { RegistrationEligibilityNote } from "@/features/tournament/components/registration-eligibility-note";

const meta = {
  title: "Tournament/Registration eligibility note",
  component: RegistrationEligibilityNote,
  parameters: { docs: { description: { component: "Optional multiline note in tournament registration. The explanation stays associated with the control. The workflow and staff determine eligibility. REG-010 and KBUI-028 apply." } } },
} satisfies Meta<typeof RegistrationEligibilityNote>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
