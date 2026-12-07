import { createClient } from '@supabase/supabase-js'

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  ADMIN_USER_ID,
  ADMIN_EMAIL,
  NEW_ADMIN_PASSWORD,
} = process.env

const fail = (message) => {
  console.error(`\n✖ ${message}\n`)
  process.exit(1)
}

if (!SUPABASE_URL) {
  fail('Falta SUPABASE_URL en .env.admin.local')
}

if (!SUPABASE_SERVICE_ROLE_KEY || SUPABASE_SERVICE_ROLE_KEY.includes('REEMPLAZA')) {
  fail('Falta SUPABASE_SERVICE_ROLE_KEY en .env.admin.local')
}

if (!ADMIN_USER_ID) {
  fail('Falta ADMIN_USER_ID en .env.admin.local')
}

if (!NEW_ADMIN_PASSWORD || NEW_ADMIN_PASSWORD.includes('REEMPLAZA')) {
  fail('Falta NEW_ADMIN_PASSWORD en .env.admin.local')
}

if (NEW_ADMIN_PASSWORD.length < 8) {
  fail('La nueva contraseña debe tener al menos 8 caracteres')
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

const { data: current, error: getError } = await supabase.auth.admin.getUserById(ADMIN_USER_ID)

if (getError) {
  fail(`No se pudo leer el usuario: ${getError.message}`)
}

if (!current?.user) {
  fail('No se encontró el usuario indicado')
}

if (ADMIN_EMAIL && current.user.email !== ADMIN_EMAIL) {
  fail(`El usuario ${ADMIN_USER_ID} no corresponde a ${ADMIN_EMAIL}`)
}

const { data, error } = await supabase.auth.admin.updateUserById(ADMIN_USER_ID, {
  password: NEW_ADMIN_PASSWORD,
})

if (error) {
  fail(`No se pudo actualizar la contraseña: ${error.message}`)
}

console.log(`\n✔ Contraseña actualizada para ${data.user.email}`)
console.log('\nSiguiente paso: cerrar las sesiones de ese usuario.')
console.log('Ejecuta scripts/revoke-admin-sessions.sql en el SQL Editor de Supabase.')
console.log('\nCuando termines, borra .env.admin.local o al menos su service role key.')
