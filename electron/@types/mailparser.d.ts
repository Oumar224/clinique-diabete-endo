declare module 'mailparser' {
  export interface ParsedMailAddress {
    address?: string
    name?: string
  }

  export interface ParsedMail {
    messageId?: string
    subject?: string
    date?: Date
    text?: string
    html?: string | false
    from?: { value?: ParsedMailAddress[]; text?: string } | ParsedMailAddress[]
    to?: unknown
  }

  export function simpleParser(source: Buffer | string, options?: Record<string, unknown>): Promise<ParsedMail>
}
