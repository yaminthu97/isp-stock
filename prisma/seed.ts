import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '../generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter })

// Material Master seed matches the codes/names found in the real
// "OA1 Stock List August.xlsx" file (see PROJECT-SPEC.md section 4),
// not the brief's generic Router/Modem/Power-Adapter examples.
const materials = [
  { code: 'A1', name: 'ONU', trackingType: 'SERIAL' as const, unit: 'pcs' },
  { code: 'A2', name: 'ONU Dual', trackingType: 'SERIAL' as const, unit: 'pcs' },
  { code: 'A3', name: 'Patch Chord UPC', trackingType: 'QUANTITY' as const, unit: 'pcs' },
  { code: 'A4', name: 'Patch Chord APC', trackingType: 'QUANTITY' as const, unit: 'pcs' },
  { code: 'A5', name: 'Sleeve', trackingType: 'QUANTITY' as const, unit: 'pcs' },
  { code: 'A6', name: 'Sleeve Cover', trackingType: 'QUANTITY' as const, unit: 'pcs' },
  { code: 'A7', name: 'Drop Cable', trackingType: 'QUANTITY' as const, unit: 'm' },
  { code: 'A8', name: 'Pigtail', trackingType: 'QUANTITY' as const, unit: 'pcs' },
  { code: 'A9', name: 'ATB Box', trackingType: 'QUANTITY' as const, unit: 'pcs' },
]

const teams = [
  { code: 'OA1', name: 'Team OA1' },
  { code: 'OA2', name: 'Team OA2' },
]

// Starting price list — extend via Billing → Service Plans as more come up.
const servicePlans = [
  { label: '25 Mbps', mbps: 25, amount: 32000 },
  { label: '30 Mbps', mbps: 30, amount: 40000 },
]

async function main() {
  for (const team of teams) {
    await prisma.team.upsert({
      where: { code: team.code },
      update: {},
      create: team,
    })
  }

  for (const material of materials) {
    await prisma.material.upsert({
      where: { code: material.code },
      update: {},
      create: material,
    })
  }

  for (const plan of servicePlans) {
    await prisma.servicePlan.upsert({
      where: { label: plan.label },
      update: {},
      create: plan,
    })
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com'
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!'

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } })
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10)
    await prisma.user.create({
      data: {
        name: 'Admin',
        email: adminEmail,
        passwordHash,
        role: 'ADMIN',
      },
    })
    console.log(`Seeded admin user: ${adminEmail} / ${adminPassword} (change this password after first login)`)
  } else {
    console.log(`Admin user ${adminEmail} already exists, skipping.`)
  }

  console.log(`Seeded ${teams.length} teams, ${materials.length} materials, and ${servicePlans.length} service plans.`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
