import { expect, type APIRequestContext } from '@playwright/test'

type Phase = 'qualification' | 'finals' | 'qualification_ties' | 'final_ties' | 'tag_ties'

// The staff routes for one discipline, called with one token. `path` is the staff bracket URL.
// Each method sends one request and returns that route's own response body.
export class StaffClient {
  private readonly request: APIRequestContext
  private readonly token: string
  private readonly path: string

  constructor(request: APIRequestContext, token: string, path: string) {
    this.request = request
    this.token = token
    this.path = path
  }

  readBracket() {
    return this.send('GET', this.path)
  }

  async roundId(phase: Phase, number: number): Promise<number> {
    const rounds: { id: number; number: number }[] = (await this.readBracket()).state[phase]
    return rounds.find(round => round.number === number)!.id
  }

  addCompetitorBatch(revision: number, competitors: { name: string; club: string }[]) {
    return this.send('POST', `${this.path}/competitors/batch`, { revision, competitors })
  }

  importRegistrations(revision: number, chosen: { pass_ids: number[]; registration_ids: number[] }) {
    return this.send('POST', `${this.path}/competitors/import-registrations`, { revision, ...chosen })
  }

  setRoundCount(revision: number, qualification_round_count: number) {
    return this.send('PATCH', this.path, { revision, qualification_round_count })
  }

  generateRound(revision: number, pairing_seed: string) {
    return this.send('POST', `${this.path}/qualification-rounds`, { revision, pairing_seed })
  }

  generateFinals(revision: number) {
    return this.send('POST', `${this.path}/finals`, { revision })
  }

  publishRound(roundId: number, revision: number) {
    return this.send('POST', `${this.tournament}/rounds/${roundId}/publish`, { revision, publication_authorized: true })
  }

  closeRound(roundId: number, revision: number) {
    return this.send('POST', `${this.tournament}/rounds/${roundId}/close`, { revision })
  }

  startMatch(matchId: number, revision: number) {
    return this.send('POST', `${this.tournament}/matches/${matchId}/start`, { revision })
  }

  recordResult(matchId: number, revision: number, exchanges: { side: string; kind: string }[]) {
    return this.send('POST', `${this.tournament}/matches/${matchId}/record-result`, { revision, exchanges, confirmed: true, outcome: 'normal' })
  }

  reopenMatch(matchId: number, revision: number) {
    return this.send('POST', `${this.tournament}/matches/${matchId}/reopen`, { revision })
  }

  private get tournament() {
    return this.path.slice(0, this.path.lastIndexOf('/brackets/'))
  }

  private async send(method: 'GET' | 'PATCH' | 'POST', url: string, data?: object) {
    const headers = { Authorization: `Bearer ${this.token}` }
    const response = await this.request.fetch(url, { method, headers, data })
    expect(response.ok(), await response.text()).toBeTruthy()
    return response.json()
  }
}
