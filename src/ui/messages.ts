import pc from 'picocolors'


export function bannerMessage(): string {
  return [].join('\n')
}

export function introMessage(): string {
  return 'Create a ChaiBuilder app'
}

export function cancelledMessage(): string {
  return 'Cancelled.'
}

export function finalSuccess(opts: { appDir: string; pm: string }): string {
  return [
    `App ready at ${opts.appDir}`,
    '',
    `  cd ${opts.appDir}`,
    `  ${opts.pm} dev`,
    '',
    'Open http://localhost:3000/admin',
    '',
    'Please remember to setup your media storage.',
    '',
    'Happy building!',
  ].join('\n')
}
