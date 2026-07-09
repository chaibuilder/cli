import { getPayloadLocal, printResult } from './_lib'

async function main() {
  try {
    const payload = await getPayloadLocal()
    const result = await payload.find({
      collection: 'users',
      limit: 1,
      overrideAccess: true,
    })

    const user = result.docs[0]
    printResult({
      ok: true,
      data: {
        exists: Boolean(user),
        ...(user
          ? {
              userId: String(user.id),
              email: typeof user.email === 'string' ? user.email : undefined,
            }
          : {}),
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
