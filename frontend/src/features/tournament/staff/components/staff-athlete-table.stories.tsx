import { useTranslation } from "react-i18next";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link } from "react-router-dom";
import { routes } from "@/routes";
import { StaffAthleteTable } from "@/features/tournament/staff/components/staff-athlete-table";
import "@/features/tournament/staff/components/payment-reviews.css";

const meta = {
  title: "Tournament staff/Athlete table", component: StaffAthleteTable,
  parameters: { docs: { description: { component: "Filterable and sortable registration list. The parent supplies the registration action. The scrollable table shares review-table presentation. KBUI-029 applies." } } },
  args: { registrations: [{ registration_number: "T1-000001-1", full_name: "Atleta de exemplo", social_name: null, product_name: "Inscrição de exemplo", registration_status: "confirmed", payment_status: "confirmed", parental_consent_required: false, tags: [] }], renderRegistrationAction: number => <RegistrationAction number={number} /> },
} satisfies Meta<typeof StaffAthleteTable>;
export default meta;
type Story = StoryObj<typeof meta>;
export const WithRegistration: Story = {};
export const ParentalConsentRequired: Story = { args: { registrations: [{ ...meta.args.registrations[0], parental_consent_required: true }] } };
export const Empty: Story = { args: { registrations: [] } };

function RegistrationAction({ number }: { number: string }) {
  const { t } = useTranslation("staffAthletes");
  return <Link className="secondary-button" to={routes.staffTournamentAthleteHref(1, number)}>{t("manageRegistration")}</Link>;
}
