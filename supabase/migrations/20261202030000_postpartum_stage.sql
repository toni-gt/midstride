-- Postpartum as a life stage (core audience is women 25-40).
alter type public.life_stage add value if not exists 'postpartum' before 'unsure';
