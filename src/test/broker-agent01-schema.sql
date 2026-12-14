-- Isolated broker regression fixture: schema only, all test users are synthetic.

CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;

CREATE SCHEMA auth;

CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, phone_confirmed_at timestamptz);

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;

CREATE TYPE public.app_role AS ENUM ('admin','contractor','homeowner','affiliate');

CREATE TABLE public.user_roles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, role public.app_role);

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;

CREATE TABLE public.affiliates(id uuid PRIMARY KEY DEFAULT gen_random_uuid());

CREATE TABLE public.contractors(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, business_name text);

CREATE TABLE public.checkout_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_profile_id uuid, checkout_status text);

CREATE TABLE public.contractor_activation_ledger(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, action text, source text, metadata jsonb);

CREATE TABLE public.contractor_subscriptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid);

CREATE TABLE public.properties(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, address text, private_details jsonb);

ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

CREATE POLICY property_owner ON public.properties FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());

CREATE TABLE public.profiles (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text,
  full_name text,
  avatar_url text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  salutation text,
  first_name text,
  last_name text,
  account_type text DEFAULT 'homeowner'::text,
  referral_code text,
  affiliate_code text,
  invited_by_user_id uuid,
  language text DEFAULT 'fr'::text,
  postal_code text,
  address_line_1 text,
  city text,
  province text DEFAULT 'QC'::text,
  country text DEFAULT 'CA'::text,
  onboarding_completed boolean DEFAULT false,
  language_pref text NOT NULL DEFAULT 'fr'::text,
  alex_persona text NOT NULL DEFAULT 'advisor'::text,
  quiet_hours_start integer NOT NULL DEFAULT 21,
  quiet_hours_end integer NOT NULL DEFAULT 8,
  preferred_channel text NOT NULL DEFAULT 'email'::text,
  is_profile_complete boolean NOT NULL DEFAULT false,
  profile_completion_score integer NOT NULL DEFAULT 0,
  onboarding_status text DEFAULT 'phone_verified'::text,
  CONSTRAINT "profiles_invited_by_user_id_fkey" FOREIGN KEY (invited_by_user_id) REFERENCES auth.users(id),
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "profiles_referral_code_key" UNIQUE (referral_code),
  CONSTRAINT "profiles_user_id_key" UNIQUE (user_id)
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.broker_profiles (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  profile_id uuid,
  agency_name text,
  city text,
  service_areas text[] DEFAULT '{}'::text[],
  specialties text[] DEFAULT '{}'::text[],
  languages text[] DEFAULT '{}'::text[],
  years_experience integer,
  avg_price_min numeric,
  avg_price_max numeric,
  style text,
  license_number text,
  bio text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT "broker_profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "broker_profiles_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(user_id) ON DELETE CASCADE,
  CONSTRAINT "broker_profiles_profile_id_key" UNIQUE (profile_id)
);

ALTER TABLE public.broker_profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.promo_codes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,
  label text,
  description text,
  discount_type text NOT NULL DEFAULT 'percentage'::text,
  discount_value numeric NOT NULL DEFAULT 0,
  eligible_plan_codes text[] NOT NULL DEFAULT '{}'::text[],
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit_total integer,
  usage_limit_per_business integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  currency text DEFAULT 'cad'::text,
  duration_type text DEFAULT 'once'::text,
  duration_in_months integer,
  applies_to_billing_intervals text[] DEFAULT '{}'::text[],
  is_internal_only boolean DEFAULT false,
  is_partner_only boolean DEFAULT false,
  partner_id uuid,
  is_founder_offer boolean DEFAULT false,
  is_stackable boolean DEFAULT false,
  stripe_coupon_id text,
  stripe_promotion_code_id text,
  created_by uuid,
  archived_at timestamptz,
  description_public text,
  current_redemptions_count integer DEFAULT 0,
  affiliate_id uuid,
  CONSTRAINT "promo_codes_affiliate_id_fkey" FOREIGN KEY (affiliate_id) REFERENCES affiliates(id) ON DELETE SET NULL,
  CONSTRAINT "promo_codes_code_key" UNIQUE (code),
  CONSTRAINT "promo_codes_pkey" PRIMARY KEY (id)
);

ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.promo_code_redemptions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  promo_code_id uuid NOT NULL,
  user_id uuid,
  contractor_id uuid,
  normalized_email text,
  normalized_phone text,
  checkout_session_id uuid,
  redemption_count_for_user integer DEFAULT 0,
  status text NOT NULL DEFAULT 'reserved'::text,
  redeemed_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  CONSTRAINT "promo_code_redemptions_checkout_session_id_fkey" FOREIGN KEY (checkout_session_id) REFERENCES checkout_sessions(id) ON DELETE SET NULL,
  CONSTRAINT "promo_code_redemptions_contractor_id_fkey" FOREIGN KEY (contractor_id) REFERENCES contractors(id) ON DELETE CASCADE,
  CONSTRAINT "promo_code_redemptions_pkey" PRIMARY KEY (id),
  CONSTRAINT "promo_code_redemptions_promo_code_id_fkey" FOREIGN KEY (promo_code_id) REFERENCES promo_codes(id) ON DELETE CASCADE,
  CONSTRAINT "promo_code_redemptions_status_check" CHECK ((status = ANY (ARRAY['reserved'::text, 'applied'::text, 'rejected'::text, 'consumed'::text, 'reversed'::text])))
);

ALTER TABLE public.promo_code_redemptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.system_audit_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_type text NOT NULL DEFAULT 'system'::text,
  actor_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  before_state jsonb,
  after_state jsonb,
  source text,
  request_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);

ALTER TABLE public.system_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage all broker profiles" ON public.broker_profiles FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Brokers can manage their own profile" ON public.broker_profiles FOR ALL TO authenticated USING ((profile_id = auth.uid())) WITH CHECK ((profile_id = auth.uid()));

CREATE POLICY "Public can view broker profiles" ON public.broker_profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT TO public WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO public USING ((auth.uid() = user_id));

CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT TO public USING ((auth.uid() = user_id));

CREATE POLICY "Users can read own redemptions" ON public.promo_code_redemptions FOR SELECT TO authenticated USING (((user_id = auth.uid()) OR (contractor_id IN ( SELECT contractors.id
   FROM contractors
  WHERE (contractors.user_id = auth.uid())))));

CREATE POLICY "Admins can manage promo codes" ON public.promo_codes FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can read active public promo codes" ON public.promo_codes FOR SELECT TO authenticated USING (((active = true) AND (is_internal_only = false)));

CREATE OR REPLACE FUNCTION public.generate_referral_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.referral_code IS NULL THEN
    NEW.referral_code := lower(substr(md5(NEW.user_id::text || extract(epoch from now())::text), 1, 8));
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $function$
;

CREATE TRIGGER trg_profiles_referral_code BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION generate_referral_code();

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_promo_codes_updated_at BEFORE UPDATE ON public.promo_codes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON auth.users TO service_role;
