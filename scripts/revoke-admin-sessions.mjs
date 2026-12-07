import { createClient } from '@supabase/supabase-js'

const {
  SUPABASE_URL,
  VITE_SUPABASE_URL,
  SUPABASE_ANON_KEY,
  VITE_SUPABASE_ANON_KEY,
  ADMIN_EMAIL,
  NEW_ADMIN_PASSWORD,
} = process.env

const url = SUPABASE_URL || VITE_SUPABASE_URL
const anonKey = SUPABASE_ANON_KEY || VITE_SUPABASE_ANON_KEY

const fail = (message) => {
  console.error(`\n✖ ${message}\n`)
  process.exit(1)
}

if (!url || !anonKey) {
  fail('Faltan SUPABASE_URL / anon key')
}

if (!ADMIN_EMAIL || !NEW_ADMIN_PASSWORD) {
  fail('Faltan ADMIN_EMAIL / NEW_ADMIN_PASSWORD en .env.admin.local')
}

const supabase = createClient(url, anonKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

const { data, error } = await supabase.auth.signInWithPassword({
  email: ADMIN_EMAIL,
  password: NEW_ADMIN_PASSWORD,
})

if (error) {
  fail(`No se pudo iniciar sesión para cerrar sesiones: ${error.message}`)
}

if (!data?.session) {
  fail('No se creó una sesión. Puede que la cuenta tenga MFA; usa scripts/revoke-admin-sessions.sql')
}

const { error: signOutError } = await supabase.auth.signOut({ scope: 'global' })

if (signOutError) {
  fail(`No se pudieron cerrar las sesiones: ${signOutError.message}`)
}

console.log(`\n✔ Sesiones globales cerradas para ${ADMIN_EMAIL}`)
console.log('La contraseña nueva quedó activa. Entra de nuevo con ella.')
