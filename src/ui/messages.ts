import pc from 'picocolors'
import path from 'node:path'


export function introMessage(): string {
  return `Create a ${pc.bold(pc.yellow('chaiBuilder'))} app`
}

export function cancelledMessage(): string {
  return 'Cancelled.'
}

export function finalSuccess(opts: { appDir: string; runCmd: string; email?: string }): string {
  const relPath = path.relative(process.cwd(), opts.appDir) || '.'
  const runCmd = opts.runCmd
  const adminUrl = pc.blue(pc.underline('http://localhost:3000/admin'))
  const openStep = opts.email
    ? `Open ${adminUrl} and log in with ${opts.email}`
    : `Open ${adminUrl}`

  return [
    `App successfully created!`,
    '',
    `  Next steps:`,
    `    ${pc.cyan('1.')} cd ${relPath}`,
    `    ${pc.cyan('2.')} ${runCmd}`,
    `    ${pc.cyan('3.')} ${openStep}`,
    '',
    `  Optional ${pc.dim('(can be done now or before deploying to production):')}`,
    `    • Set up media storage`,
    `    • Add your AI API token`,
    `    ${pc.dim('→ See docs:')} ${pc.blue(pc.underline('https://chaibuilder.com/docs/setup'))}`,
    '',
    `  ${pc.magenta('Happy building!')} 🚀`,
  ].join('\n')
}
