import { getPayloadLocal, parseArgv, printResult, requireArg } from './_lib'

async function main() {
  try {
    const args = parseArgv(process.argv.slice(2))
    const email = requireArg(args, 'email')
    const password = requireArg(args, 'password')

    const payload = await getPayloadLocal()

    const existing = await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })

    if (existing.docs.length > 0) {
      printResult({
        ok: false,
        error: `User already exists: ${email}`,
        code: 'USER_EXISTS',
      })
      process.exit(1)
    }

    const user = await payload.create({
      collection: 'users',
      data: {
        email,
        password,
        role: 'super_admin',
      },
      overrideAccess: true,
    })

    printResult({
      ok: true,
      data: {
        userId: String(user.id),
        email: user.email,
      },
    })
  } catch (error) {
    printResult({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    })
    process.exit(1)
  }
}

main()
