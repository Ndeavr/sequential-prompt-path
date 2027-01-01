DROP POLICY IF EXISTS "nav_menu_items_public_read" ON public.navigation_menu_items;
DROP POLICY IF EXISTS "nav_context_rules_public_read" ON public.navigation_context_rules;
DROP POLICY IF EXISTS "role_mismatch_public_read" ON public.role_mismatch_content;
DROP POLICY IF EXISTS "Anyone can read review taxonomy" ON public.review_theme_taxonomy;
REVOKE SELECT ON public.navigation_menu_items, public.navigation_context_rules, public.role_mismatch_content, public.review_theme_taxonomy FROM anon;