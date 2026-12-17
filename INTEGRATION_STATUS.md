# Integration Status

| Integration | Current classification | Evidence / limitation |
|---|---|---|
| Payment gateway | Mock / simulator | Providers are named `RAZORPAY_SIM`, `STRIPE_SIM`, and `CASHFREE_SIM`. No verified provider SDK or signed production callback lifecycle was identified. Completion is now dev-only. |
| Payment webhook | Development-only HMAC path | Missing verification secret returns 503. Configure distinct secret per provider through secret management and verify official signatures before production. |
| Email | Configurable, unverified | Order service has SMTP properties; browser receipt code has EmailJS integration. No delivery environment or end-to-end provider test was available. |
| SMS / WhatsApp | Not implemented or not verified | No authorized provider credentials/configuration identified. |
| GST e-invoicing / e-way bill | Not implemented / awaiting credentials | UI/exports do not establish official regulatory integration. |
| Courier providers | Not implemented / not verified | Shipment workflows exist; no verified third-party dispatch provider observed. |
| Maps / routing | Local route/map functionality | No production maps/routing provider credentials or provider abstraction was established. |
| Cloud object storage | Not implemented | No configured private storage or signed URL flow identified. |
| Tally / Zoho | Export compatibility only | Accounting export endpoints do not prove a live integration. |
| LLM provider | Disabled in browser | Requires a server-side, tenant-aware proxy and secret management before activation. |
| Eureka | Implemented for local service discovery | Production discovery/security/health behavior not verified. |

## Activation rule

Do not report successful settlement, regulatory submission, courier dispatch, or message delivery without provider-confirmed results and verified callbacks. Credentials, paid plans, provider approval, and end-to-end sandbox tests remain external blockers.
## Continuation provider audit

| Integration | Classification and verification |
|---|---|
| Order SMTP and EmailJS | Configurable integrations. Credential-backed delivery has yet to be exercised on this stack. Manual invitation links are available. |
| SMS, WhatsApp and notification email channels | No verified adapter behind the notification send or retry endpoints. External requests report unavailable. In-app notifications continue to store messages. |
| Payment providers | Local payment-link simulation and webhook scaffolding. Customer checkout is unavailable pending a verified provider. Cash receipt and refund tests exercise internal records only. |
| GST e-invoice and e-way bills | The previous code produced local identifiers. Those routes now require a verified provider. The local database scan found no stored IRNs or e-way bill numbers. |
| Third-party courier dispatch | The previous route produced a local AWB. Dispatch now reports unavailable. The local database scan found no stored third-party AWBs. Internal dispatch and public tracking continue. |
| Map and analytics | Local route and GPS features, with no verification of a commercial route or map provider. ML health is reachable. |
| Tally and Zoho | File exports. Import and reconciliation in the target applications remain unverified. |

