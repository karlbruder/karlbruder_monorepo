import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkspaceNavigationLinks } from "@/components/workspace-navigation";

const meta = {
  title: "Components/Workspace navigation",
  component: WorkspaceNavigationLinks,
  parameters: { docs: { description: { component: "Contextual workspace destinations. Provide translated labels and identify the current destination. The surrounding layout supplies navigation permissions and routing. KBUI-043 through KBUI-048 apply." } } },
  render: args => <LocalizedNavigation {...args} />,
  args: { workspace: {
    context: "",
    label: "Torneio de exemplo",
    destinations: [
      { href: "/example/settings", label: "", current: true, icon: "tournaments" },
      { href: "/example/athletes", label: "" },
      { href: "/example/waitlist", label: "" },
    ],
    transitions: [{ href: "/tournaments", label: "" }],
  } },
} satisfies Meta<typeof WorkspaceNavigationLinks>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Tournament: Story = {};

function LocalizedNavigation(args: React.ComponentProps<typeof WorkspaceNavigationLinks>) {
  const { t } = useTranslation("navigation");
  return <WorkspaceNavigationLinks {...args} workspace={{ ...args.workspace, context: t("tournamentAdministration"), destinations: args.workspace.destinations.map((item, index) => ({ ...item, label: t((["settings", "athletes", "waitlist"] as const)[index]) })), transitions: args.workspace.transitions.map(item => ({ ...item, label: t("allTournaments") })) }} />;
}
