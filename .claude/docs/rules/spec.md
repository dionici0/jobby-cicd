# Spec (business rules)

Scope: how business rules are defined, referenced and kept in sync with the code. The spec in
**`docs/spec/`** is the source of truth for **what Joby must do**; these rules govern how code
changes relate to it.

## Where things live

| File | Content |
|---|---|
| `docs/spec/README.md` | Process, conventions, Jira ticket template, staged plan |
| `docs/spec/00-glosario.md` | Domain terms and the meaning of every status |
| `docs/spec/01-…06-*.md` | One file per domain: current behavior, rules (`RN-…`), related findings |
| `docs/spec/07-matriz-eventos.md` | Event → impact on student/company matrix |
| `docs/spec/preguntas-abiertas.md` | Pending decisions (`P-…`) with options and recommendation |
| `docs/spec/hallazgos.md` | Verified bugs/security/infra findings (`HZ-…`), ready for tickets |
| `docs/spec/tickets.md` | The MVP tickets (one per feature), the ticket template and the parallel-work rules |
| `docs/spec/decisiones.md` | Decision log (`DEC-…`) |

IDs: `RN-<DOM>-NN` rule · `P-<DOM>-NN` open question · `HZ-NN` finding · `DEC-NNN` decision.
Domains: `CTA` cuentas · `EMP` empresa · `VAC` vacante · `POS` postulación · `ADM` administración ·
`NOT` notificaciones · `GEN` cross-cutting. IDs are never reused.

## Rules for code changes

- **Before changing behavior** in registration, login, companies, vacancies, applications, admin or
  notifications, read the matching `docs/spec/0N-*.md` and find the rule (`RN-…`) that covers it.
- **Do not implement a rule marked ❓ Abierta.** Its decision is pending in
  `preguntas-abiertas.md`; ask the user instead of choosing an option. 🟡 *Por ratificar* rules
  describe current behavior: keep them unless the task says otherwise.
- **A behavior change without a spec change is not accepted.** If the code must behave differently
  from the spec, update the rule (or ask) in the same MR.
- **Traceability:** the test that proves a rule includes its ID in the `describe`/`it` name
  (e.g. `it("RN-POS-04 permite retirar una postulación en revisión", …)`). Commit bodies and MR
  descriptions reference the IDs they implement or fix.
- **Close the loop:** when a rule is implemented, update its *Código* status in the domain file
  (✅ / 🟠 / ❌ / ⬜); when a finding is fixed, add the Jira key and mark it in `hallazgos.md`.
- New findings discovered while working go to `hallazgos.md` with the next free `HZ-NN`, severity,
  evidence (`path:line`) and whether they are verified or a suspicion.

## Tickets (Jira)

Tickets live in Jira, project **KAN** (`bolsa-trabajo.atlassian.net`). Each ticket covers one complete
feature with all its rules and findings (DEC-077); the list, the template (plain Spanish, with steps to
reproduce in each role's UI) and the rules for working in parallel are in `docs/spec/tickets.md`. When a
ticket is created, add its key there and in `hallazgos.md`. Do not create, edit or transition Jira
issues unless the user asks.

## Summary

- `docs/spec/` defines *what* Joby does; `.claude/docs/rules/` defines *how* the code is written.
- Read the domain spec before changing core behavior; never decide a ❓ rule on your own.
- Every behavior change updates the spec; every rule-proving test carries the rule ID.
