insert into public.waitlist_interest_keys(key,label_he,active) values
  ('emergency_medicine_base_a','רפואה דחופה — התמחות בסיס שלב א׳',true),
  ('emergency_medicine_base_b','רפואה דחופה — התמחות בסיס שלב ב׳',true),
  ('emergency_medicine_upper_a','רפואה דחופה — התמחות על חלק א׳',true),
  ('emergency_medicine_upper_b','רפואה דחופה — התמחות על חלק ב׳',true),
  ('radiology_base_a','רדיולוגיה אבחנתית — התמחות בסיס שלב א׳',true),
  ('radiology_base_b','רדיולוגיה אבחנתית — התמחות בסיס שלב ב׳',true),
  ('radiology_upper_a','רדיולוגיה אבחנתית — התמחות על חלק א׳',true),
  ('radiology_upper_b','רדיולוגיה אבחנתית — התמחות על חלק ב׳',true),
  ('pediatric_surgery_base_a','כירורגיית ילדים — התמחות בסיס שלב א׳',true),
  ('pediatric_surgery_base_b','כירורגיית ילדים — התמחות בסיס שלב ב׳',true),
  ('pediatric_surgery_upper_a','כירורגיית ילדים — התמחות על חלק א׳',true),
  ('pediatric_surgery_upper_b','כירורגיית ילדים — התמחות על חלק ב׳',true),
  ('rehabilitation_base_a','רפואה פיזיקלית ושיקום — התמחות בסיס שלב א׳',true),
  ('rehabilitation_base_b','רפואה פיזיקלית ושיקום — התמחות בסיס שלב ב׳',true),
  ('rehabilitation_upper_a','רפואה פיזיקלית ושיקום — התמחות על חלק א׳',true),
  ('rehabilitation_upper_b','רפואה פיזיקלית ושיקום — התמחות על חלק ב׳',true),
  ('nuclear_medicine_base_a','רפואה גרעינית — התמחות בסיס שלב א׳',true),
  ('nuclear_medicine_base_b','רפואה גרעינית — התמחות בסיס שלב ב׳',true),
  ('nuclear_medicine_upper_a','רפואה גרעינית — התמחות על חלק א׳',true),
  ('nuclear_medicine_upper_b','רפואה גרעינית — התמחות על חלק ב׳',true)
on conflict (key) do nothing;
update public.waitlist_interest_keys set label_he = replace(label_he, 'שלב', 'חלק') where key in ('genetics_a','genetics_b');
