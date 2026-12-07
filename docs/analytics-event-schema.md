# Privacy-first analytics event schema (v1)
Consent is OFF by default. An explicit checkbox on /privacy enables event calls; clearing it immediately disables future calls. No cookie or remote consent identifier is used. Browser storage may be blocked; such failures must preserve opt-out.

Allowed JSON: exactly `{"schema":1,"event":"help_opened"}` with event in:
- `help_opened`: help page opened
- `help_topic_viewed`: one of the contextual help links clicked (topic ID intentionally NOT collected)
- `wallet_connect_clicked`: click intent only; not account or network
- `allocation_started`: entry to allocation creation, not a financial value
- `payment_started`: entry to payment request, not a payment identifier

**No arbitrary properties or free text.** Server enforces exact two-key allowlist, valid content type and small body limit, rejecting unknown properties and values. No IP, headers, referrer, address, wallet connection code, XDR, payment metadata or identities are retained. Current /api/analytics endpoint drops valid events without persistence; analytics dashboards and retention are not implemented. Any future aggregate counter must undergo privacy review and have a published retention policy before activation. This does NOT imply active analytics metrics are already available.
