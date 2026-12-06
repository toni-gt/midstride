-- Run on launch day (Supabase SQL editor or apply via MCP): ends every staff-granted tester pass.
-- Passes also expire on their own (current ones on 2027-01-05). Paying subscriptions are untouched.
update subscriptions set comp_until = null where comp_until is not null;
