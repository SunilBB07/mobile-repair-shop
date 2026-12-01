-- 0010_staff_manage.sql — staff_manage permission for the invite-staff Edge Function
--
-- The invite-staff Edge Function allows the owner OR any role granted the
-- staff_manage permission to add staff. This migration adds the permission to
-- the permission matrix and grants it to the manager role (owners always pass
-- via user_can(), which returns true for owners unconditionally).
--
-- 1. Add staff_manage to the permission names list (documentation).
-- 2. Grant staff_manage to the manager role.
-- 3. Manager can now add staff via the invite-staff Edge Function.

-- 1. Grant staff_manage to the manager role (owner is always true in user_can).
insert into public.role_permissions (role, permission, allowed)
values ('manager', 'staff_manage', true)
on conflict (role, permission)
do update set allowed = excluded.allowed;

-- 2. Ensure the permission is documented in the permission names list above
--    (role_permissions.permission is free text, so no schema change needed).
