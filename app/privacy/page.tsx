import Link from "next/link";
import { AnalyticsSettings } from "../analytics-settings";
export const metadata={title:"Privacy | Stelloc"};
export default function PrivacyPage(){return <div className="workspace-page narrow-page"><p className="kicker">PUBLIC INFORMATION · 2026-12-08</p><h1>Privacy notice</h1>
 <p>Stelloc is a Testnet development workspace. Wallet connection can expose a public account address to this browser and to the configured backend when you initiate a transaction. The backend may process transaction and organisation metadata; its retention rules must be confirmed with the maintainers.</p>
 <p>Browser storage can hold unsigned form progress, preferences and local notes. Do not enter secrets or real financial data. Stellar ledger transactions are public and cannot be erased by this site. The application does not need your recovery phrase or private key.</p>
 <AnalyticsSettings/>
 <p>Browser and hosting providers may process technical request metadata independently. This is a project notice, not a claim of regulatory compliance. For enquiries, see <Link href="/support">support and security reporting</Link>.</p>
 </div>}
