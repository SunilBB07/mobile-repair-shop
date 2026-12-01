-- =====================================================================
-- ⚠️ WARNING: Yeh file TEST / DEMO ke liye hai.
-- ⚠️ Production database mein is file ko kabhi nahi chalayein.
-- Migration 0001 mein sirf owner account insert hota hai;
-- test accounts aur demo data sirf yahan hain.
-- =====================================================================

-- Phase 1 seed — testing ke liye
-- Owner aur ek staff account; settings defaults.

insert into public.staff (email, name, phone, role) values
  ('owner@odhavmobs.com', 'Owner', '9XXXXXXXXX', 'owner'),
  ('staff@odhavmobs.com', 'Staff / Technician', '9XXXXXXXXX', 'staff')
on conflict (email) do nothing;

-- Shop ke default settings
insert into public.settings (key, value) values
  ('shop_name', 'OdhavMobs Telecom'),
  ('shop_address', '117/1, Ground Floor, Main Market Road, Near Bus Stop, Ranasan, Talod, Sabarkantha, Gujarat 383305'),
  ('shop_phone', '+91 9XXXX XXXXX'),
  ('shop_whatsapp', '919XXXXXXXXX'),
  ('warranty_text', 'Repaired part par shop ki warranty hai. Terms aur conditions shop par apply honge.'),
  ('invoice_terms', 'Payment policy: advance + balance delivery par. Due amounts 7 din mein clear hone chahiye.'),
  ('gst_enabled', 'false'),
  ('gst_rate', '18'),
  ('gstin', ''),
  ('wa_template_receipt', 'Namaste {name} ji, aapka repair receipt taiyaar hai. Job {job_no} — total {total}, advance {advance} already received. Aapka device {model} status: {status}.'),
  ('wa_template_status', '{name} ji, job {job_no} ka status badal gaya hai: {status}. Expected delivery: {expected}.'),
  ('wa_template_ready', '{name} ji, aapka device {model} taiyaar hai! Aapka job {job_no}. Aapka aakar lena hai.'),
  ('wa_template_invoice', '{name} ji, aapka bill {bill_no} hai. Total {total}. Payment karein aur receipt mangiye. Thank you!')
on conflict (key) do nothing;

-- Test customer + job
insert into public.customers (name, mobile, address) values
  ('Rahul Patel', '9876543210', 'Ranasan, Talod')
on conflict (mobile) do nothing;

-- Note: auth.users entry owner@odhavmobs.com ke liye Supabase Auth se
-- email OTP ya Google login se banayein (migration trigger role set kar degi).
