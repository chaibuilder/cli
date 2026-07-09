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

    const user = existing.docs[0]
    if (!user) {
      printResult({
        ok: false,
        error: `User not found: ${email}`,
        code: 'USER_NOT_FOUND',
      })
      process.exit(1)
    }

    await payload.update({
      collection: 'users',
      id: user.id,
      data: { password },
      overrideAccess: true,
    })

    printResult({
      ok: true,
      data: {
        userId: String(user.id),
        email,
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
