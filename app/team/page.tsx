import { OrganizationOnboarding } from "../organization-onboarding";
import { OrganizationAdmin } from "../organization-admin";
export default function TeamPage() {
  return <section className="workspace-page narrow-page"><OrganizationOnboarding /><OrganizationAdmin /></section>;
}
