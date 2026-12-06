import type { InviteCode } from '../types/settings'

export const INVITE_CODE_PREFIX = 'FORJA-'
export const INVITE_CODE_MAX_USES = 10

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 5

export function isInviteAvailable(code: InviteCode): boolean {
  return code.revokedAt === null && code.uses < code.maxUses
}

export type InviteCodeState = 'ativo' | 'esgotado' | 'revogado'

export function getInviteCodeState(code: InviteCode): InviteCodeState {
  if (code.revokedAt !== null) return 'revogado'
  return code.uses < code.maxUses ? 'ativo' : 'esgotado'
}

/** Gera um código "FORJA-XXXXX" que não colide com os existentes (comparação sem diferenciar maiúsculas). */
export function generateInviteCode(existingCodes: string[], random: () => number = Math.random): string {
  const taken = new Set(existingCodes.map((code) => code.toUpperCase()))
  for (;;) {
    let suffix = ''
    for (let index = 0; index < CODE_LENGTH; index += 1) {
      suffix += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]
    }
    const code = `${INVITE_CODE_PREFIX}${suffix}`
    if (!taken.has(code)) return code
  }
}
