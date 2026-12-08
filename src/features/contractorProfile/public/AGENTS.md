# Public contractor profile
- Profile styling stays scoped to `publicProfile.css`; booking actions reuse the authenticated address-first dashboard calendar and login return path. Why: one profile model, no global rebrand or fabricated bookings.

- Interactive territory maps pin only city centres from the public `cities` table, frame with clamped zoom and fall back to the city list plus an external city link; never business addresses, polygons or world views. Why: service areas are cities, not verified coverage zones.
- The above-the-fold contractor summary (`ProfileSummary`) is shared by the public profile and the dashboard phone preview; status comes only from `contractors.public_status`. Why: one truthful rendering, no fabricated badges.

- Approved illustrated coverage maps use solid royal blue served sectors, thin blue-gray neighboring outlines with transparent interiors and transparent backgrounds; no text inside the drawing. Use the contractor’s actual published territories. These are illustrations, not precise coverage boundaries. Jean Édouard Fanfan / La Boîte à Outils uses Montréal, Laval and Rive-Sud; Québec/Limoilou was a style example only.
