# Prompts

`hardened.md` and `naive.md` arrive in phases 1 and 2. They carry the placeholder
`{{CANARY}}`; the real canary strings are generated at deploy time and stored as
Worker secrets, never in this repository (handover rule 4).
