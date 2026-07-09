export function generatePayloadSecret(randomBytesFn: (n: number) => Buffer): string {
  return randomBytesFn(32).toString('hex')
}
