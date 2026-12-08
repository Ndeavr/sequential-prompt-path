-- Synthetic isolated PostgreSQL test only. Never run this fixture remotely.
CREATE ROLE service_role;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE TABLE public.profiles (user_id uuid UNIQUE, first_name text, email text, full_name text);
CREATE TABLE public.properties (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, address text, full_address text, normalized_address text, city text, province text, country text, postal_code text, property_type text, latitude numeric, longitude numeric, created_at timestamptz DEFAULT now());
CREATE TABLE public.projects (id uuid DEFAULT gen_random_uuid(), user_id uuid, property_id uuid, title text, description text, subcategory text, status text, urgency text, budget_min numeric, budget_max numeric, matching_status text);
CREATE TABLE public.leads (id uuid DEFAULT gen_random_uuid(), owner_profile_id uuid, property_id uuid, lead_type text, city text, intent text, project_category text, budget_min numeric, budget_max numeric, urgency text, language text, status text, matching_status text, payload jsonb);
CREATE TABLE public.project_intake_keys (idempotency_key text, user_id uuid, project_id uuid, lead_id uuid, source text, UNIQUE(user_id,idempotency_key));
INSERT INTO properties(id,user_id,address,city) VALUES ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','123 rue Exemple','Laval');