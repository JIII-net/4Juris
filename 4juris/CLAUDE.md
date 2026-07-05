# 4JURIS

Read docs/4juris-ceo-plan.md before any work. It is the source of truth for
architecture, scope, conventions, tests, and design. M1 only — the milestone
gates are binding: no M2 work until the pilot lawyer has used M1 for 4+ weeks
AND a peso price has been agreed.

Hard rules (from the engineering review):
- Money is integer centavos. The ledger is append-only; corrections are
  reversing rows. Never add UPDATE paths to fee_entries or payments.
- All user-facing queries run with the user JWT so RLS applies. service_role
  exists only in supabase/functions/. Never import it into src/.
- Every file access goes through the app (signed URLs + metering event).
  No raw storage bucket URLs, ever.
- Store UTC, render Asia/Manila.
- Client SMS: plain English, firm name only, never the case name.

## Skill routing
- "does this work?" / testing → /qa
- before landing → /review, then /ship
