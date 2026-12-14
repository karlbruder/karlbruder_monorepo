import { BracketsHome } from "@/features/brackets/components/brackets-home";
import { ApplicationFooter } from "@/components/application-footer";

export default function BracketsRoute() {
  return (
    <div className="application-page">
      <main className="brackets-page">
        <BracketsHome />
      </main>

      <ApplicationFooter />
    </div>
  );
}