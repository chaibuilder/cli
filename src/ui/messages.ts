export function introMessage(): string {
  return 'Create a ChaiBuilder app'
}

export function cancelledMessage(): string {
  return 'Cancelled.'
}

export function finalSuccess(opts: {
  appDir: string
  pm: string
  email?: string
}): string {
  const lines = [
    `App ready at ${opts.appDir}`,
    '',
    `  cd ${opts.appDir}`,
    `  ${opts.pm} dev`,
    '',
    'Open http://localhost:3000/admin',
  ]
  if (opts.email) {
    lines.push(`Admin email: ${opts.email}`)
  }
  return lines.join('\n')
}
