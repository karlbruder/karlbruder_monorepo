import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkspaceNavigationLinks } from "@/components/workspace-navigation";

const meta = {
  title: "Components/Workspace navigation",
  component: WorkspaceNavigationLinks,
  parameters: { docs: { description: { component: "Contextual workspace destinations. Provide translated labels and identify the current destination. The surrounding layout supplies navigation permissions and routing. KBUI-043 through KBUI-048 apply." } } },
  args: { workspace: {
    context: "Torneio",
    label: "Torneio de exemplo",
    destinations: [
      { href: "/example/settings", label: "Configuração", current: true, icon: "tournaments" },
      { href: "/example/athletes", label: "Atletas" },
      { href: "/example/waitlist", label: "Lista de espera" },
    ],
    transitions: [{ href: "/tournaments", label: "Todos os torneios" }],
  } },
} satisfies Meta<typeof WorkspaceNavigationLinks>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Tournament: Story = {};
