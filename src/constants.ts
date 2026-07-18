import type { DbChoice } from './core/context.js'

export const TEMPLATE_REPO = 'github:chaibuilder/chaibuilder-app'

/** Template branch to pull for each database type. */
export const TEMPLATE_BRANCHES: Record<DbChoice, string> = {
  sqlite: 'main',
  postgres: 'postgres',
}

export const TEMPLATE_SOURCE =
  process.env.CHAIBUILDER_TEMPLATE ?? `${TEMPLATE_REPO}#${TEMPLATE_BRANCHES.sqlite}`

/**
 * Resolve the template source for the chosen database. Postgres pulls the
 * `postgres` branch; SQLite pulls `main`. A `CHAIBUILDER_TEMPLATE` env override
 * (used in tests / local dev) always wins.
 */
export function templateSource(dbChoice: DbChoice): string {
  if (process.env.CHAIBUILDER_TEMPLATE) return process.env.CHAIBUILDER_TEMPLATE
  return `${TEMPLATE_REPO}#${TEMPLATE_BRANCHES[dbChoice]}`
}

export const DEFAULT_APP_NAME = 'my-chai-app'
export const JSON_PROTOCOL_PREFIX = 'CHAI_JSON:'
export const REQUIRED_ENV_VARS = [
  'DATABASE_URL',
  'PAYLOAD_SECRET',
  'CHAIBUILDER_APP_KEY',
] as const
export const WARN_ENV_GROUPS = {
  s3: ['BUCKET_NAME', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'],
  smtp: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
} as const

export const DEFAULT_APP_THEME = {
  fontFamily: { heading: "Arial", body: "Arial" },
  borderRadius: "6px",
  colors: {
    background: ["#FFFFFF", "#09090B"],
    foreground: ["#09090B", "#FFFFFF"],
    primary: ["#2563EB", "#3B82F6"],
    "primary-foreground": ["#FFFFFF", "#FFFFFF"],
    secondary: ["#F4F4F5", "#27272A"],
    "secondary-foreground": ["#09090B", "#FFFFFF"],
    muted: ["#F4F4F5", "#27272A"],
    "muted-foreground": ["#71717A", "#A1A1AA"],
    accent: ["#F4F4F5", "#27272A"],
    "accent-foreground": ["#09090B", "#FFFFFF"],
    destructive: ["#EF4444", "#7F1D1D"],
    "destructive-foreground": ["#FFFFFF", "#FFFFFF"],
    border: ["#E4E4E7", "#27272A"],
    input: ["#E4E4E7", "#27272A"],
    ring: ["#2563EB", "#3B82F6"],
    card: ["#FFFFFF", "#09090B"],
    "card-foreground": ["#09090B", "#FFFFFF"],
    popover: ["#FFFFFF", "#09090B"],
    "popover-foreground": ["#09090B", "#FFFFFF"],
  },
} as const;

export const DEFAULT_HOME_SEO = {
  title: "Back At You",
  jsonLD: "",
  keyword: "",
  noIndex: false,
  ogTitle: "Back At You",
  noFollow: false,
  metaOther: "",
  description: "",
  canonicalUrl: "",
  ogDescription: "",
} as const;

export function getDefaultHomeSeo(appName: string) {
  return {
    ...DEFAULT_HOME_SEO,
    title: appName,
    ogTitle: appName,
  };
}

export const DEFAULT_BLOCKS = [
    {
        "styles": "#styles:,min-h-screen w-full flex flex-col items-center justify-center bg-background p-6 font-sans",
        "tag": "div",
        "backgroundImage": "",
        "_id": "_t8tsG",
        "_type": "Box",
        "_name": "Onboarding Full Screen",
        "_bid": "RVTjJ5"
    },
    {
        "styles": "#styles:,w-full max-w-md mx-auto flex flex-col items-center text-center space-y-8",
        "tag": "div",
        "backgroundImage": "",
        "_id": "p2pFa_",
        "_parent": "_t8tsG",
        "_type": "Box",
        "_name": "Box",
        "styles_attrs": {
            "data-animation": "fade-in|ease-out|700|0|once"
        }
    },
    {
        "styles": "#styles:,block mb-4",
        "tag": "picture",
        "backgroundImage": "",
        "_id": "_0dL2Y",
        "_parent": "p2pFa_",
        "_type": "Box",
        "_name": "Picture"
    },
    {
        "styles": "#styles:,w-48 h-auto object-contain mx-auto",
        "image": "https://www.chaibuilder.com/api/media/file/lockup-horizontal-light-ZUc9GXsCiv.png",
        "width": "300",
        "height": "80",
        "mobileImage": "",
        "mobileWidth": "",
        "mobileHeight": "",
        "alt": "ChaiBuilder Logo",
        "lazyLoading": "true",
        "_id": "VMZPqk",
        "_parent": "_0dL2Y",
        "_type": "Image",
        "_bid": "dS8zaz"
    },
    {
        "styles": "#styles:,space-y-3",
        "tag": "div",
        "backgroundImage": "",
        "_id": "t8R6Nr",
        "_parent": "p2pFa_",
        "_type": "Box",
        "_name": "Box"
    },
    {
        "tag": "h2",
        "styles": "#styles:,text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground",
        "content": "Hi, All set for you.",
        "_id": "c1drUL",
        "_parent": "t8R6Nr",
        "_type": "Heading",
        "_bid": "wzPBe6"
    },
    {
        "styles": "#styles:,text-muted-foreground text-base sm:text-lg",
        "content": "<p>Your workspace is ready to go. Let's start building something amazing.</p>",
        "_id": "x8Jkfm",
        "_parent": "t8R6Nr",
        "_type": "Paragraph"
    },
    {
        "styles": "#styles:,w-full sm:w-auto mt-4",
        "content": "",
        "_id": "WP9IWJ",
        "_parent": "p2pFa_",
        "_type": "Span",
        "tag": "span"
    },
    {
        "styles": "#styles:,dt#btn dt#btn-primary h-12 px-8 w-full group text-base font-semibold shadow-lg hover:shadow-xl transition-all rounded-xl sm:w-auto",
        "content": "Button",
        "icon": "",
        "iconSize": 16,
        "iconPos": "order-last",
        "link": {
            "type": "url",
            "href": "/admin/login",
            "target": "_self"
        },
        "prefetchLink": false,
        "_id": "uH2Wcg",
        "_type": "Button",
        "styles_attrs": {
            "type": "button",
            "aria-label": "Go to builder"
        },
        "_bid": "xEMQzy",
        "_parent": "WP9IWJ"
    },
    {
        "styles": "#styles:,",
        "content": "Go to builder",
        "_id": "o19wNz",
        "_parent": "uH2Wcg",
        "_type": "Span",
        "tag": "span",
        "_bid": "8blDGi"
    },
    {
        "styles": "#styles:,order-last ml-2 transition-transform group-hover:translate-x-1",
        "tag": "div",
        "backgroundImage": "",
        "_id": "o7OtfV",
        "_parent": "uH2Wcg",
        "_type": "Box",
        "_name": "Box",
        "_bid": "6iQwtl"
    },
    {
        "styles": "#styles:,",
        "icon": "<svg xmlns=\"http://www.w3.org/2000/svg\" class=\"lucide lucide-arrow-right\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M5 12h14m-7-7l7 7l-7 7\"/></svg>",
        "width": "20",
        "height": "20",
        "_id": "KGIFEF",
        "_parent": "o7OtfV",
        "_type": "Icon",
        "_bid": "wV5qLM"
    },
    {
        "styles": "#styles:,w-full pt-8 mt-8 border-t border-border/60 flex flex-col items-center gap-3",
        "tag": "div",
        "backgroundImage": "",
        "_id": "iPJLb3",
        "_parent": "p2pFa_",
        "_type": "Box",
        "_name": "Box"
    },
    {
        "styles": "#styles:,rte text-xs font-semibold text-muted-foreground uppercase tracking-widest",
        "content": "<p style='text-align: center;'>Helpful resources</p>",
        "_id": "bqP2iz",
        "_parent": "iPJLb3",
        "_type": "Paragraph",
        "_bid": "WwUIwg"
    },
    {
        "styles": "#styles:,inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors hover:underline underline-offset-4",
        "content": "Link text goes here",
        "link": {
            "href": "https://www.chaibuilder.com/docs",
            "target": "_blank"
        },
        "prefetchLink": false,
        "_id": "hn3ka0",
        "_parent": "iPJLb3",
        "_type": "Link",
        "_bid": "yT_POE"
    },
    {
        "styles": "#styles:, w-[16px] h-[16px] lucide lucide-book-open",
        "icon": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z'></path><path d='M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'></path></svg>",
        "width": "16",
        "height": "16",
        "_id": "Dv-q2Z",
        "_parent": "hn3ka0",
        "_type": "Icon"
    },
    {
        "styles": "#styles:,text-black",
        "content": "Documentation",
        "_id": "sn4J4f",
        "_parent": "hn3ka0",
        "_type": "Text"
    }
] as const;
