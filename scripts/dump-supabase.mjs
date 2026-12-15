import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.local', quiet: true })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Configure NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local')
  process.exit(1)
}

const baseUrl = supabaseUrl.replace(/\/+$/, '')
const headers = {
  apikey: serviceRoleKey,
  Authorization: `Bearer ${serviceRoleKey}`
}
const pageSize = 1000

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

async function requestJson(url) {
  const response = await fetch(url, { headers })
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`HTTP ${response.status} em ${new URL(url).pathname}: ${body.slice(0, 300)}`)
  }
  return response
}

async function dumpTable(table) {
  const rows = []
  let total = null

  for (let offset = 0; ; offset += pageSize) {
    const response = await requestJson(
      `${baseUrl}/rest/v1/${table}?select=*&limit=${pageSize}&offset=${offset}`
    )

    const contentRange = response.headers.get('content-range')
    const totalMatch = contentRange?.match(/\/(\d+)$/)
    if (totalMatch) total = Number(totalMatch[1])

    const batch = await response.json()
    rows.push(...batch)

    if (batch.length < pageSize) break
  }

  if (total !== null && rows.length !== total) {
    throw new Error(`${table}: esperadas ${total} linhas, obtidas ${rows.length}`)
  }

  return { rows, total: total ?? rows.length }
}

async function dumpAuthUsers() {
  const users = []

  for (let page = 1; ; page++) {
    const response = await requestJson(
      `${baseUrl}/auth/v1/admin/users?page=${page}&per_page=${pageSize}`
    )
    const body = await response.json()
    const batch = Array.isArray(body.users) ? body.users : []
    users.push(...batch)

    if (batch.length < pageSize) break
  }

  return users
}

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex')
}

async function main() {
  const dumpDir = path.resolve('dumps', `supabase-${timestamp()}`)
  const dataDir = path.join(dumpDir, 'data')
  const schemaDir = path.join(dumpDir, 'schema')

  await fs.mkdir(dataDir, { recursive: true, mode: 0o700 })
  await fs.mkdir(schemaDir, { recursive: true, mode: 0o700 })
  await fs.chmod(dumpDir, 0o700)

  const openApiResponse = await requestJson(`${baseUrl}/rest/v1/`)
  const openApiText = JSON.stringify(await openApiResponse.json(), null, 2)
  const openApiPath = path.join(schemaDir, 'openapi.json')
  await fs.writeFile(openApiPath, openApiText, { mode: 0o600 })
  await fs.chmod(schemaDir, 0o700)

  const openApi = JSON.parse(openApiText)
  const tables = Object.keys(openApi.definitions ?? {}).sort()
  if (tables.length === 0) {
    throw new Error('Nenhuma tabela encontrada no schema OpenAPI do Supabase')
  }

  const counts = {}
  for (const table of tables) {
    const { rows, total } = await dumpTable(table)
    await fs.writeFile(
      path.join(dataDir, `${table}.json`),
      JSON.stringify(rows, null, 2),
      { mode: 0o600 }
    )
    counts[table] = total
    console.log(`${table}: ${total} linha(s)`)
  }
  await fs.chmod(dataDir, 0o700)

  const authUsers = await dumpAuthUsers()
  await fs.writeFile(
    path.join(dumpDir, 'auth-users.json'),
    JSON.stringify(authUsers, null, 2),
    { mode: 0o600 }
  )
  console.log(`auth.users: ${authUsers.length} usuário(s)`)

  const files = [
    'auth-users.json',
    'schema/openapi.json',
    ...tables.map(table => `data/${table}.json`)
  ]
  const checksums = {}
  for (const file of files) {
    const content = await fs.readFile(path.join(dumpDir, file))
    checksums[file] = sha256(content)
  }

  const manifest = {
    exported_at: new Date().toISOString(),
    source_host: new URL(baseUrl).host,
    format: 'json',
    counts: {
      tables: counts,
      auth_users: authUsers.length
    },
    files: checksums,
    notes: [
      'Dump lógico via PostgREST e Auth Admin API.',
      'Não inclui DDL, RLS, triggers, funções nem hashes de senha.',
      'schema/openapi.json contém a descrição das tabelas e colunas expostas pela API.'
    ]
  }
  await fs.writeFile(
    path.join(dumpDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    { mode: 0o600 }
  )

  const readme = [
    'Dump lógico do Supabase',
    '',
    `Gerado em: ${manifest.exported_at}`,
    `Origem: ${manifest.source_host}`,
    '',
    'Conteúdo:',
    '- data/*.json: linhas completas das tabelas públicas expostas pela API.',
    '- auth-users.json: usuários retornados pela Auth Admin API (sem hashes de senha).',
    '- schema/openapi.json: metadados de tabelas e colunas expostos pelo PostgREST.',
    '- manifest.json: contagens e checksums SHA-256.',
    '',
    'ATENÇÃO: contém dados pessoais. Não versionar nem compartilhar.',
    '',
    'Limitações: este dump não captura DDL completo, políticas RLS, triggers,',
    'funções ou hashes de senha. Para isso é necessária uma conexão direta',
    'PostgreSQL (pg_dump) ou a Management API do Supabase.'
  ].join('\n') + '\n'
  await fs.writeFile(path.join(dumpDir, 'README.txt'), readme, { mode: 0o600 })

  console.log(`\nDump salvo em: ${dumpDir}`)
}

main().catch(error => {
  console.error(`Falha no dump: ${error.message}`)
  process.exit(1)
})
