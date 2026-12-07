import Link from "next/link";
export const metadata={title:"Product status | Stelloc"};
export const dynamic="force-dynamic";
export default async function StatusPage(){
  const checkedAt=new Date().toISOString();
  // Independent status content remains available even during a backend outage.
  return <div className="workspace-page narrow-page"><p className="kicker">PUBLIC STATUS · {checkedAt.slice(0,10)}</p><h1>Product status</h1>
    <p><strong>Development preview:</strong> Testnet-only experimental software, not approved for production funds. This page does not claim live uptime or a successful backend health check.</p>
    <section className="ui-card help-card"><h2>Service communications</h2><p>Current incident announcements: no incident feed is connected. An absent incident report is not proof that the API, indexer or Stellar network is healthy.</p><p>For errors, check your wallet network, retry read-only queries, and contact the maintainers through the <Link href="/support">support page</Link>. Do not repeatedly submit a pending transaction.</p></section>
    <section className="ui-card help-card"><h2>Known limitations</h2><p>Some allocation balances and portfolio views require backend read endpoints not yet available. Local rejection notes are not recorded on chain. Production authentication and independent security assessment remain incomplete.</p><p>Last page generated: <time dateTime={checkedAt}>{checkedAt}</time>.</p></section>
  </div>;
}
