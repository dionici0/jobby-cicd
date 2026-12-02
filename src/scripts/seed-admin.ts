import { PrismaClient } from '@prisma/client'
import { crearSuperAdminDesdeEntorno } from './superAdmin'

// Crea el primer superadmin (DEC-048). Necesita ADMIN_EMAIL y ADMIN_PASSWORD: sin ellas se detiene
// sin crear nada. La contraseña nunca se muestra.
// Uso: npx tsx --env-file=.env src/scripts/seed-admin.ts (o con las variables ya en la terminal).

const prisma = new PrismaClient()

async function main() {
  const { correo, creado } = await crearSuperAdminDesdeEntorno(prisma)

  if (!creado) {
    console.log(`El SuperAdministrador ${correo} ya existe en la base de datos. No se cambió nada.`)
    return
  }

  console.log('✅ SuperAdministrador creado exitosamente.')
  console.log(`Email: ${correo}`)
  console.log('Contraseña: la de ADMIN_PASSWORD (no se muestra).')
  console.log('Por favor, inicia sesión para completar el perfil.')
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    console.error('No se creó ningún administrador.')
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
