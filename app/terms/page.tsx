import Link from "next/link";
export const metadata={title:"Terms and Testnet warning | Stelloc"};
export default function TermsPage(){return <div className="workspace-page narrow-page"><p className="kicker">PUBLIC INFORMATION · 2026-12-08</p><h1>Terms and Testnet warning</h1>
 <p><strong>Development-only software.</strong> Stelloc is experimental and intended solely for Stellar Testnet. No guarantee of uptime, transaction finality, security or fitness for real-money operations is provided.</p>
 <p>Never submit real funds, recovery phrases or private keys. You control your wallet and must inspect every transaction before signing. Backend-generated unsigned transactions are not trustworthy without wallet review.</p>
 <p>These are provisional project usage disclosures, not professionally reviewed legal terms. Refer to the repository&apos;s <a href="https://github.com/Stellocation/Stelloc-Frontend/blob/main/LICENSE">Apache 2.0 license</a> for software licensing. Questions: <Link href="/support">contact maintainers</Link>.</p></div>}
