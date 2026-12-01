-- ============================================================================
-- Manual repair for malformed legacy Auth records. Not part of normal setup.
-- Some older installations inserted Auth users directly with incomplete fields.
-- This can prevent Supabase Auth from loading those users.
-- Inspect the SELECT results and back up the database before running DELETE.
-- The public.staff table is not modified by this script.
-- ============================================================================

-- 1. Inspect potentially malformed rows; this query does not change data.
SELECT id, email, aud, role, is_sso_user, confirmation_token, email_confirmed_at, created_at
FROM auth.users
WHERE aud IS NULL
   OR is_sso_user = true
   OR confirmation_token IS NULL
ORDER BY created_at;

-- 2. Delete only after reviewing the SELECT results and planning account recovery.
-- WARNING: confirm the owner can recover access before removing an Auth user.
-- Recreate affected users through the Supabase dashboard, not raw Auth inserts.
DELETE FROM auth.users
WHERE aud IS NULL
   OR is_sso_user = true
   OR confirmation_token IS NULL;

-- 3. Check whether any matching rows remain.
SELECT count(*) AS broken_rows_remaining
FROM auth.users
WHERE aud IS NULL
   OR is_sso_user = true
   OR confirmation_token IS NULL;
