-- pin_helper_search_path
-- Migration 10: pin_helper_search_path
alter function private.default_days(int) set search_path = '';
alter function private.round_load(numeric) set search_path = '';
