-- ============================================================================
-- 0002_fix_broken_auth_users.sql — EK BAAR RUN KAREIN (manual fix)
-- ----------------------------------------------------------------------------
-- Problem: PR #8 ke add_staff() ne auth.users mein SQL se raw INSERT kiya,
-- jisse rows kharab ho gayin (aud/role/instance_id NULL, is_sso_user=true).
-- Supabase Auth aise rows ko read nahi kar pati — login fail (server_error).
--
-- Ye file sirf kharab rows saaf karti hai — public.staff ka koichange nahi.
-- Pehle SELECT dekhein, confirm karein, fir DELETE run karein.
-- ============================================================================

-- 1. Kharab rows dekho (sirf inspect — koi change nahi)
SELECT id, email, aud, role, is_sso_user, confirmation_token, email_confirmed_at, created_at
FROM auth.users
WHERE aud IS NULL
   OR is_sso_user = true
   OR confirmation_token IS NULL
ORDER BY created_at;

-- 2. Kharab rows hataao (SELECT ke output confirm karne ke baad hi run karein)
--    WARNING: agar owner account (owner@example.com) is SELECT mein
--    aata hai toh usay DELETE se pahle Supabase Dashboard se fir se create
--    karein (Authentication → Users → Add user, Auto Confirm tick karein),
--    isliye owner ka email yaad rakhein.
DELETE FROM auth.users
WHERE aud IS NULL
   OR is_sso_user = true
   OR confirmation_token IS NULL;

-- 3. Safait check — ab koi kharab row nahi honi chahiye
SELECT count(*) AS broken_rows_remaining
FROM auth.users
WHERE aud IS NULL
   OR is_sso_user = true
   OR confirmation_token IS NULL;
