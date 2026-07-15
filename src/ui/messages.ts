import pc from 'picocolors'
import path from 'node:path'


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
  const relPath = path.relative(process.cwd(), opts.appDir) || '.'
  const runCmd = opts.pm === 'npm' ? 'npm run dev' : `${opts.pm} dev`

  return [
    `${pc.green('✔')} App successfully created!`,
    '',
    `  Next steps:`,
    `  ${pc.cyan(`cd ${relPath}`)}`,
    `  ${pc.cyan(runCmd)}`,
    '',
    `  Then open ${pc.blue(pc.underline('http://localhost:3000/admin'))} in your browser.`,
    '',
    `  ${pc.yellow('Note:')} Please remember to set up your media storage and AI API token.`,
    '',
    `  ${pc.magenta('Happy building!')} 🚀`,
  ].join('\n')
}
