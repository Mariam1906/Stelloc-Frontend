import Link from "next/link";
import { helpTopics,HELP_CONTENT_VERSION } from "../help-content";
import { HelpVisitEvent } from "../analytics-guide";
export const metadata={title:"Help | Stelloc"};
export default function HelpPage(){return <div className="workspace-page narrow-page"><HelpVisitEvent/><section className="page-heading"><div><p className="kicker">IN-APP GUIDE · v{HELP_CONTENT_VERSION}</p><h1>Learn the Stelloc workflow</h1><p>Plain-language guidance for Testnet allocations, independent approvals and wallet errors. No account is needed to read this page.</p></div></section>
  <nav aria-label="Help topics" className="help-topics">{helpTopics.map(t=><a key={t.id} href={"#"+t.id}>{t.title}</a>)}</nav>
  {helpTopics.map(t=><article className="ui-card help-card" key={t.id} id={t.id}><h2>{t.title}</h2><p>{t.body}</p><p><strong>Example:</strong> {t.example}</p></article>)}
  <p><Link href="/status">Service status and product limitations</Link> · <Link href="/support">Support and security reporting</Link></p></div>}
