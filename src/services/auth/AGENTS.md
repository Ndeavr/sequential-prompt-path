# src/services/auth

- Post-login destination and active role come only from `src/services/auth/activeRole.ts` (per-user explicit choice, then priority) and `roleHomePath`; a remembered bare role home never overrides it. Why: ad-hoc primary-role logic sent multi-role accounts to the homeowner space.
