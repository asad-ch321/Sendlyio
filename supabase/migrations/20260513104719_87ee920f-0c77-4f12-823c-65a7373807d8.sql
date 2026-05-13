
REVOKE EXECUTE ON FUNCTION public.increment_inbox_send_count(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_inbox_send_count(uuid) TO service_role;
