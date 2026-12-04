-- Ricetta: densità intermedie previste (gravity pre-sparge e pre-boil), oltre a OG e FG
alter table public.recipes add column if not exists target_pre_sparge_gravity numeric(5,3);
alter table public.recipes add column if not exists target_pre_boil_gravity numeric(5,3);
notify pgrst, 'reload schema';
