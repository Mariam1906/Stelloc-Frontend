"use client";
import { useEffect, useState } from "react";
import { analyticsConsent, setAnalyticsConsent } from "./analytics";
export function AnalyticsSettings() {
  const [enabled,setEnabled]=useState(false);
  useEffect(()=>setEnabled(analyticsConsent()),[]);
  function change(value:boolean){setAnalyticsConsent(value);setEnabled(value);}
  return <section aria-labelledby="analytics-title" className="ui-card help-card">
    <h2 id="analytics-title">Optional product analytics</h2>
    <p>Off by default. With permission, the app can send only approved feature-use event names. No wallet addresses, payment details, connection codes, URLs or identifiers are sent. The current endpoint does not save or forward events.</p>
    <label className="privacy-toggle"><input type="checkbox" checked={enabled} onChange={e=>change(e.target.checked)}/> Allow anonymous feature-use events</label>
    <p><small>You can withdraw consent here at any time. This preference stays in this browser only.</small></p>
  </section>;
}
