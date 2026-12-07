import { LiveAudit } from "../live-audit";
import { ReceiptsPanel } from "../receipts";
export default function RecordsPage() {
  return <section className="workspace-page narrow-page"><LiveAudit /><ReceiptsPanel /></section>;
}
