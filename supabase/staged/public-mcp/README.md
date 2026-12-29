# UNPRO — consumer MCP distribution (staged)

## Intended experience

A homeowner asks an external assistant for help with renovation. The connector can offer Clara's official conversation, request explicit permission to list that account's own property IDs and cities, then ask the canonical matcher for one eligible professional. Its output is a preview, not a booking or availability confirmation. The user completes qualification and booking with Clara. An entrepreneur can open the official UNPRO registration landing page. Links use a fixed AI-assistant attribution tag, never a homeowner's data.

The existing OAuth UNPRO MCP remains the internal/admin surface; its private commercial tools are not in this consumer server. Its public profile lookups use public RLS and verified-active status rather than treating profile search as matching. No duplicate CRM, recommendation engine, calendar, payment or data model.

## Release sequence (do not deploy automatically)

1. Inspect the active revision and verify the existing OAuth issuer and public SDK handler, including audience/client and per-user scopes. Retest existing admin MCP independently.
2. Approve publication and cost controls. Deploy the narrowly scoped canonical "mcp_reno_preview" action with the existing matcher. It preserves the authenticated owner check; deliberately skips Google geocoding; radius/exclusion decisions must remain fail-closed. Legacy "reno_preview" remains unchanged. An older backend cannot recognize the new action. Never fall back to the older action.
3. Copy this staged directory (only index.ts and consumer.ts) to the dedicated consumer edge function, with gateway JWT handling and OAuth discovery verified against the existing SDK. Keep UNPRO_PUBLIC_MCP_RELEASED unset until hosted authorization, privacy, rate limits, origin, no external geocoding, and no booking mutation checks succeed. No service role key for public reads.
4. Verify actual protocol initialize, tools/list and tools/call in MCP Inspector; tool set must contain only continue_with_clara, list_my_property_options, recommend_professional, join_unpro. Real owner/nonowner negative tests need authorized QA accounts, not production customer records. Use only QA properties; confirm zero sends, no calendar writes, no charges.
5. Validate real mobile Clara handoff, property selection, canonical recommendation and existing calendar booking separately. The public connector does not report booking or calendar availability; do not advertise embedded booking until that end-to-end path is verified. Do not direct users to unverified or simulated calendar routes.
6. Test a private custom MCP connection in ChatGPT and independently in Claude; platform policies and review are separate. Submit for public distribution only once the connector is stable and the user approves. No guaranteed recommendation by third-party assistants.
7. Measure real attributed arrivals and verified bookings in existing conversion reporting; query parameters alone are not evidence of a visit, sale or appointment. No new analytics table in this change.

## Local checks (synthetic, zero network)

Run from repository root: `node --test supabase/staged/public-mcp/consumer.test.ts`. This tests the adapter and its fail-closed contract, not deployment or the SDK handshake. Review the production match-lead owner and eligibility gates; hosted OAuth, SDK bundling, property RLS, rate limiting, source verification and real booking remain release gates. Do not equate synthetic matches with verified contractor supply.
