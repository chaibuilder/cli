export const TEMPLATE_SOURCE =
  process.env.CHAIBUILDER_TEMPLATE ?? 'github:chaibuilder/chaibuilder-app'
export const DEFAULT_APP_NAME = 'my-chai-app'
export const JSON_PROTOCOL_PREFIX = 'CHAI_JSON:'
export const REQUIRED_ENV_VARS = [
  'DATABASE_URL',
  'PAYLOAD_SECRET',
  'CHAIBUILDER_APP_KEY',
  'NEXT_PUBLIC_SERVER_URL',
  'NEXT_PUBLIC_SUBDOMAIN',
] as const
export const WARN_ENV_GROUPS = {
  s3: ['BUCKET_NAME', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'],
  smtp: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
} as const
