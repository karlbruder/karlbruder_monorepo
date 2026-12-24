import { readFileSync } from 'node:fs'
import { join } from 'node:path'

type CancellationRegistration = { tournamentId: number; registrationNumber: string }

type FixtureData = {
  tag_tie_breaks: Record<'repeat' | 'manual', { tournament_id: number; pass_id: number; registration_ids: number[] }>
  password_recovery: { id: string; email: string; password: string }
  staff_role_changes: { manager_id: string; manager_email: string; target_id: string; target_email: string; public_tournament_id: number; internal_tournament_id: number }
  authorization: {
    owner_tournament_id: number
    other_tournament_id: number
    internal_tournament_id: number
    owner_registration_number: string
    other_registration_number: string
    document_id: number
    accounts: Record<'owner' | 'other' | 'member' | 'admin', string>
  }
  registration_tournament_id: number
  payment_tournament_id: number
  payment_registration_number: string
  waitlist_tournament_id: number
  waitlist_refund_tournament_id: number
  payment_resubmission: { tournament_id: number; registration_number: string; staff_id: string }
  tournament_administration: { sentinel_tournament_id: number; capacity_tournament_id: number; confirmed_registration_numbers: string[]; unpaid_registration_number: string }
  staff_id: string
  cancellationRefunds: { owner: CancellationRegistration; staffCancellation: CancellationRegistration }
  staff_athlete_management: {
    tournament_id: number; registration_number: string; owner_id: string
    other_tournament_id: number; other_registration_number: string; other_tag_id: number
  }
  tournament_documents: { tournament_id: number }
  minor_consent: { tournament_id: number; owner_id: string }
  messaging: { tournament_id: number }
  tournament_list_status: {
    future_tournament_id: number
    upcoming_tournament_id: number
    registration_open_tournament_id: number
    coming_soon_tournament_id: number
    live_tournament_id: number
    concluded_tournament_id: number
  }
}

export function fixtureData(): FixtureData {
  const path = process.env.E2E_FIXTURE_FILE || join(__dirname, '.explore-fixtures.json')
  let content: string
  try {
    content = readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`E2E fixture file not found at ${path}. Check E2E_FIXTURE_FILE or start an exploration stack with E2E_MODE=explore make test-e2e.`, { cause: error })
    }
    throw error
  }
  return JSON.parse(content) as FixtureData
}

export const fixturePassword = 'E2e-fixture-password-2026!'
