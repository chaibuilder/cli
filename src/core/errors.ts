export class CliError extends Error {
  constructor(
    message: string,
    public hint?: string,
    public cause?: unknown,
  ) {
    super(message)
    this.name = 'CliError'
  }
}
