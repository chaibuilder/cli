import pc from 'picocolors'


export function bannerMessage(): string {
  return `
  `
}

export function introMessage(): string {
  return `Create a ${pc.bold(pc.yellow('chaiBuilder'))} app`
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
    'Go to http://localhost:3000/admin',
    '',
    'Please remember to setup your media storage.',
    '',
    'Happy building!',
  ].join('\n')
}
