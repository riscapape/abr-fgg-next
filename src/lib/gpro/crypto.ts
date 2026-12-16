import crypto from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_BYTES = 12

function getKey(): Buffer {
  const raw = process.env.GPRO_TOKEN_ENC_KEY?.trim()
  if (!raw) {
    throw new Error(
      'GPRO_TOKEN_ENC_KEY não configurada. Gere uma chave de 32 bytes em base64 (openssl rand -base64 32).'
    )
  }

  const key = Buffer.from(raw, 'base64')
  if (key.length !== 32) {
    throw new Error('GPRO_TOKEN_ENC_KEY inválida: deve ter exatamente 32 bytes em base64.')
  }
  return key
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(IV_BYTES)
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [iv, tag, encrypted].map(part => part.toString('base64')).join(':')
}

export function decryptSecret(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(':')
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Token do GPRO criptografado em formato inválido.')
  }

  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(ivB64, 'base64')
  )
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final()
  ])
  return decrypted.toString('utf8')
}

export function maskToken(token: string): string {
  const clean = token.trim()
  if (clean.length <= 6) return '••••'
  return `${'•'.repeat(4)}${clean.slice(-4)}`
}
