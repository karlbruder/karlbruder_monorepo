import { describe, expect, it, vi } from 'vitest'
import { createRegistration, listOwnRegistrations } from "@/features/tournament/api/registrations";
import { listPersonalRegistrations } from "@/features/tournament/api/personal-registrations";
import { listStaffRegistrations } from "@/features/tournament/staff/api/staff-registrations";
import { requestParentalConsentFormUploadUrl } from "@/features/tournament/api/parental-consent";
import { uploadFileToPresignedUrl } from "@/features/tournament/api/presigned-upload";
import type { RegistrationCreate } from "@/features/tournament/api/schemas";
import { setApiUnauthorizedHandler } from '@/lib/api-client'
import { endSessionScope } from '@/lib/session-scope'

vi.mock('@/lib/supabase-client', () => ({ supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: 'owner-token', user: { id: 'owner' } } }, error: null })) } } }))

const payload: RegistrationCreate = {
  tournament_product_id: 1,
  price_id: 1,
  acceptance_token: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  acceptance_language: "pt",
  full_name: 'Fixture Athlete',
  social_name: null,
  birth_date: '2000-01-01',
  identity_document_type: 'passport',
  identity_document_number: 'AB-123',
  email: 'athlete@example.test',
  phone: '+55 11 0000-0000',
  city: 'Fixture City',
  state_or_province: null,
  country: 'Fixture Country',
  club: null,
  instructor_name: null,
  hema_experience_description: '2 years',
  hema_started_year: null,
  previous_tournament_count: 0,
  hema_ratings_reference: null,
  handedness: null,
  category_or_eligibility_note: null,
  emergency_contact_name: 'Fixture Contact',
  emergency_contact_phone: '+55 11 0000-0001',
  declares_truthful_information: true,
  declares_has_required_equipment: true,
  declares_physically_fit: true,
  accepts_rules: true,
  accepts_data_processing: true,
  acknowledges_inherent_risks: true,
  accepts_cancellation_policy: true,
}

describe('tournament registration API', () => {
  it('loads the signed-in account registrations across tournaments', async () => {
    const registrations = [{ tournament_id: 42, tournament_name: 'Event', registration_number: 'T1-1', registration_status: 'confirmed' }]
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => registrations })
    vi.stubGlobal('fetch', request)
    vi.stubEnv('VITE_API_BASE_URL', '/api')

    expect(await listPersonalRegistrations('owner')).toEqual(registrations)
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/api\/tournaments\/registrations$/), expect.objectContaining({ headers: expect.any(Headers) }))
    expect((request.mock.calls[0][1].headers as Headers).get('Authorization')).toBe('Bearer owner-token')
  })

  it('loads staff registration summaries from the tournament registration collection', async () => {
    const summaries = [{ registration_number: 'T1-1', full_name: 'Ana', social_name: null, registration_status: 'confirmed', parental_consent_required: true, tags: [] }]
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => summaries })
    vi.stubGlobal('fetch', request)
    vi.stubEnv('VITE_API_BASE_URL', '/api')

    expect(await listStaffRegistrations('owner', 42)).toEqual(summaries)
    expect(request).toHaveBeenCalledWith('/api/staff/tournaments/42/registrations', expect.objectContaining({ headers: expect.any(Headers) }))
  })

  it('createRegistration sends JSON with the bearer token', async () => {
    const request = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        registration_number: 'T1-000001-1',
        registration_status: 'awaiting_payment',
        full_name: payload.full_name,
        email: payload.email,
        tournament_id: 1,
      }),
    })
    vi.stubGlobal('fetch', request)
    vi.stubEnv('VITE_API_BASE_URL', '/api')

    await createRegistration(1, 'owner', payload)

    const [url, options] = request.mock.calls[0]
    expect(url).toBe('/api/tournaments/1/registrations')
    expect(options.method).toBe('POST')
    expect(options.headers.get('Authorization')).toBe('Bearer owner-token')
    expect(options.headers.get('Content-Type')).toBe('application/json')
    expect(JSON.parse(options.body as string)).toEqual(payload)
  })

  it('requestParentalConsentFormUploadUrl posts with the bearer token only', async () => {
    const request = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        storage_key: 'tournaments/1/staging/user/parental_consent_form/uuid',
        upload_url: 'https://example.test/upload',
        expires_in_seconds: 900,
        required_headers: { 'Content-Type': 'application/pdf' },
      }),
    })
    vi.stubGlobal('fetch', request)
    vi.stubEnv('VITE_API_BASE_URL', '/api')

    const upload = await requestParentalConsentFormUploadUrl(42, 'owner')

    const [url, options] = request.mock.calls[0]
    expect(url).toBe('/api/tournaments/42/registrations/parental-consent-form/upload-url')
    expect(options.method).toBe('POST')
    expect(options.headers.get('Authorization')).toBe('Bearer owner-token')
    expect(upload.storage_key).toContain('parental_consent_form')
  })

  it('uploadFileToPresignedUrl sends a PUT with required headers and the file body', async () => {
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'term.pdf', { type: 'application/pdf' })
    const request = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', request)

    await uploadFileToPresignedUrl('https://example.test/upload', file, { 'Content-Type': 'application/pdf' })

    const [url, options] = request.mock.calls[0]
    expect(url).toBe('https://example.test/upload')
    expect(options.method).toBe('PUT')
    expect(options.body).toBe(file)
    expect(options.headers.get('Content-Type')).toBe('application/pdf')
  })

  it('aborts a storage upload when the session ends', async () => {
    const request = vi.fn().mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
    }))
    vi.stubGlobal('fetch', request)
    const file = new File(['proof'], 'proof.pdf', { type: 'application/pdf' })
    const upload = uploadFileToPresignedUrl('https://storage.example.test/proof', file, {})
    const outcome = upload.catch((error: unknown) => error)
    endSessionScope()
    expect(await outcome).toMatchObject({ name: 'AbortError' })
    expect(request.mock.calls[0][1].signal.aborted).toBe(true)
  })

  it('does not send backend credentials or report a storage 401 as backend unauthorized', async () => {
    const unauthorized = vi.fn()
    setApiUnauthorizedHandler(unauthorized)
    const request = vi.fn().mockResolvedValue({ ok: false, status: 401 })
    vi.stubGlobal('fetch', request)
    const file = new File(['proof'], 'proof.pdf', { type: 'application/pdf' })
    await expect(uploadFileToPresignedUrl('https://storage.example.test/proof', file, {})).rejects.toThrow('presigned-upload-401')
    expect((request.mock.calls[0][1].headers as Headers).has('Authorization')).toBe(false)
    expect(unauthorized).not.toHaveBeenCalled()
    setApiUnauthorizedHandler(null)
  })

  it('listOwnRegistrations keeps an account id on a staff row and rejects a non-string account id', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '/api')
    const staffRow = {
      registration_number: 'T42-000001-5',
      registration_status: 'awaiting_payment',
      full_name: 'Fixture Athlete',
      email: 'athlete@example.test',
      tournament_id: 42,
      user_id: 'athlete-uuid',
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [staffRow],
    }))

    await expect(listOwnRegistrations(42, 'owner')).resolves.toEqual([staffRow])

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ ...staffRow, user_id: 42 }],
    }))
    await expect(listOwnRegistrations(42, 'owner')).rejects.toThrow('invalid-registration-list')
  })
})

it("retains a current rejection reason and rejects malformed review evidence", async () => {
  const { getPaymentInstructions } = await import("@/features/tournament/api/payment-proofs");
  vi.stubEnv("VITE_API_BASE_URL", "/api");
  const body = { registration_number: "T1", registration_status: "awaiting_payment", registration_fee_amount: "10.00", payment_due_at: null,
    payment_options: { pix: { pix_key: null } }, latest_payment_proof: null,
    current_review: { document_id: 20, decision: "rejected", rejection_reason: "Unreadable", reviewed_at: "2026-11-04T12:00:00Z" },
  };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => body }));
  expect((await getPaymentInstructions(1, "T1", "owner")).current_review?.rejection_reason).toBe("Unreadable");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...body, current_review: { ...body.current_review, rejection_reason: null } }) }));
  await expect(getPaymentInstructions(1, "T1", "owner")).rejects.toThrow();
});
it("rejects payment responses for a different registration", async () => {
  const { getPaymentInstructions } = await import("@/features/tournament/api/payment-proofs");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ registration_number: "other", registration_status: "confirmed", registration_fee_amount: null, payment_due_at: null, payment_options: { pix: { pix_key: null } }, latest_payment_proof: null }) }));
  await expect(getPaymentInstructions(1, "T1", "owner")).rejects.toThrow();
});
