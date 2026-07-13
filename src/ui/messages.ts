import pc from 'picocolors'

const WORDMARK = [
  '   ____ _           _ ____        _ _     _',
  '  / ___| |__   __ _(_) __ ) _   _(_) | __| | ___ _ __',
  " | |   | '_ \\ / _` | |  _ \\| | | | | |/ _` |/ _ \\ '__|",
  ' | |___| | | | (_| | | |_) | |_| | | | (_| |  __/ |',
  '  \\____|_| |_|\\__,_|_|____/ \\__,_|_|_|\\__,_|\\___|_|',
]

export function bannerMessage(): string {
  const steam = ['        )  (', '       (   ) )', '        ) ( ('].map((l) =>
    pc.dim(l),
  )
  const cup = ['      _________', '     |  chai   |]', '      \\_______/'].map((l) =>
    pc.yellow(l),
  )
  const mark = WORDMARK.map((l) => pc.bold(pc.yellow(l)))
  const tagline = pc.dim('        Own your website. Builder.')
  return ['', ...steam, ...cup, '', ...mark, '', tagline, ''].join('\n')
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
