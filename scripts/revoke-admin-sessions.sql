-- Cierra las sesiones del admin comprometido.
-- Ejecutar en Supabase → SQL Editor.
-- Solo afecta al usuario indicado.

delete from auth.refresh_tokens
where user_id = '4b238cf0-2601-4fb6-9db7-8975d89a9b16';

delete from auth.sessions
where user_id = '4b238cf0-2601-4fb6-9db7-8975d89a9b16';

-- Los access tokens ya emitidos pueden seguir válidos hasta 1 hora.
-- Si necesitas cortarlos de inmediato, hay que rotar el JWT secret.
