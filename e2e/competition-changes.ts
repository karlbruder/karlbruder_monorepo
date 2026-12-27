import { expect, type APIRequestContext } from '@playwright/test'

type Round = { id: number; number: number }

// Set up competition state through the staff routes. `path` is the staff bracket URL.
// Rounds are given by phase and number. Every change returns the whole bracket.
export async function changeCompetition(request: APIRequestContext, token: string, path: string, change: Record<string, unknown>) {
  const headers = { Authorization: `Bearer ${token}` }
  const { action, ...body } = change
  const tournament = path.slice(0, path.lastIndexOf('/brackets/'))
  const readBracket = async () => {
    const response = await request.get(path, { headers })
    expect(response.ok(), await response.text()).toBeTruthy()
    return response.json()
  }
  const send = async (method: 'PATCH' | 'POST' | 'PUT', url: string, data: Record<string, unknown>) => {
    const response = await request.fetch(url, { method, headers, data })
    expect(response.ok(), await response.text()).toBeTruthy()
    return response.json()
  }

  if (action === 'start_match' || action === 'reopen_match' || action === 'save_match') {
    const { match_id, phase: _phase, round_number: _number, ...data } = body
    const match = `${tournament}/matches/${match_id}`
    if (action === 'save_match') await send('PUT', `${match}/result`, data)
    else await send('POST', `${match}/${action.replace('_match', '')}`, data)
    return readBracket()
  }
  if (action === 'publish_round' || action === 'close_round') {
    const { phase, round_number, ...data } = body
    const rounds: Round[] = (await readBracket()).state[phase as string]
    const round = rounds.find(candidate => candidate.number === round_number)!
    return send('POST', `${tournament}/rounds/${round.id}/${action.replace('_round', '')}`, data)
  }
  if (action === 'set_round_count') return send('PATCH', path, body)
  if (action === 'generate_round') return send('POST', `${path}/qualification-rounds`, body)
  if (action === 'generate_finals') return send('POST', `${path}/finals`, body)
  if (action === 'import_csv') return send('POST', `${path}/competitors/batch`, body)
  if (action === 'import') return send('POST', `${path}/competitors/import-registrations`, body)
  throw new Error(`Unknown change: ${String(action)}`)
}
