import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type {
  Activity, Assignment, CostCategory, Followup, Invite, JobCost, JobStep, Lead, LeadSplit, Member, Organization, Payment, Photo, Role, PayMethod,
} from './types'
import { demoBackend } from './demo'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** No Supabase keys configured → the app runs in demo mode with sample data. */
export const DEMO = !url || !key

// Invite and password-reset emails land back here with the result in the URL hash.
// Read it once, before the router or Supabase touch the hash.
const startHash = typeof location !== 'undefined' ? location.hash : ''
export const PASSWORD_LINK = /type=(invite|recovery)/.test(startHash)
export const LINK_ERROR = /error_code=otp_expired/.test(startHash)
  ? 'That link has expired. Ask for a new invite, or use "Forgot password?" below.'
  : /error=/.test(startHash) ? 'That link didn\'t work. Ask for a new one.' : ''
export const APP_URL = typeof location !== 'undefined' ? location.origin + location.pathname : ''

export type InviteResult = { status: 'sent' | 'existing' | 'saved'; email_error?: string }

export interface AuthUser { id: string; email: string }

export interface Backend {
  currentUser(): Promise<AuthUser | null>
  onAuthChange(cb: () => void): () => void
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string): Promise<void>
  signOut(): Promise<void>

  acceptInvites(): Promise<number>
  createOrganization(name: string, displayName: string): Promise<string>
  myMemberships(): Promise<(Member & { organization: Organization })[]>
  members(orgId: string): Promise<Member[]>
  updateMember(orgId: string, userId: string, patch: Partial<Member>): Promise<void>
  invites(orgId: string): Promise<Invite[]>
  invite(orgId: string, email: string, role: Role, name: string): Promise<InviteResult>
  sendPasswordReset(email: string): Promise<void>
  setPassword(password: string): Promise<void>
  ready(): Promise<void>
  deleteInvite(id: string): Promise<void>
  updateOrg(orgId: string, patch: Partial<Organization>): Promise<void>

  leads(orgId: string): Promise<Lead[]>
  /** Crew only: their assigned jobs with just the on-site fields (address, scope). */
  crewJobs(orgId: string): Promise<Lead[]>
  createLead(lead: Partial<Lead> & { org_id: string; customer_name: string }): Promise<Lead>
  updateLead(id: string, patch: Partial<Lead>): Promise<void>
  deleteLead(id: string): Promise<void>

  followups(orgId: string): Promise<Followup[]>
  completeFollowup(id: string, outcome: string): Promise<void>
  addFollowup(f: { org_id: string; lead_id: string; label: string; due_on: string; assigned_to: string | null }): Promise<void>

  activities(leadId: string): Promise<Activity[]>
  addNote(orgId: string, leadId: string, body: string): Promise<void>

  photos(leadId: string): Promise<Photo[]>
  uploadPhoto(orgId: string, leadId: string, file: File, phase: string, caption: string): Promise<void>

  payments(orgId: string): Promise<Payment[]>
  addPayment(p: { org_id: string; lead_id: string; amount: number; method: PayMethod; received_on: string; note: string }): Promise<void>

  assignments(orgId: string): Promise<Assignment[]>
  assign(a: { org_id: string; lead_id: string; user_id: string; pay_amount: number | null }): Promise<void>
  unassign(leadId: string, userId: string): Promise<void>
  setPaidOut(leadId: string, userId: string, paid: boolean): Promise<void>

  jobSteps(orgId: string): Promise<JobStep[]>
  setStep(orgId: string, leadId: string, key: string, patch: { done?: boolean; note?: string | null }): Promise<void>
  jobCosts(orgId: string): Promise<JobCost[]>
  addCost(c: NewCost, receipt?: File | null): Promise<void>
  updateCost(id: string, patch: Partial<Pick<JobCost, 'planned' | 'amount' | 'vendor' | 'category' | 'spent_on'>>): Promise<void>
  deleteCost(id: string): Promise<void>
  receiptUrl(path: string): Promise<string | null>

  /** Upload a profile photo (already shrunk) and set it as yours. */
  setAvatar(userId: string, photo: Blob | null): Promise<void>
  avatarUrl(path: string | null | undefined): string | null

  splits(orgId: string): Promise<LeadSplit[]>
  /** Replace a lead's split; pass [] to go back to one rep. */
  setSplits(orgId: string, leadId: string, rows: { user_id: string; share: number }[]): Promise<void>
}

export type NewCost = { org_id: string; lead_id: string; vendor: string; category: CostCategory; amount: number; planned: boolean; spent_on: string | null; note: string | null }

/** Fill a crew job (address + scope only) out to the Lead shape; everything else stays empty. */
export function crewLead(r: Partial<Lead>): Lead {
  return {
    id: r.id!, org_id: r.org_id!, customer_name: r.customer_name ?? '', phone: null, email: null, address: r.address ?? null, city: r.city ?? null,
    source: null, job_type: r.job_type ?? '', stage: r.stage ?? 'scheduled', estimated_value: null, sold_value: null,
    assigned_rep: null, appointment_at: null, scope_of_work: r.scope_of_work ?? null, scope_warnings: r.scope_warnings ?? null, crew_notes: r.crew_notes ?? null,
    lost_reason: null, notes: null, stage_changed_at: r.created_at ?? '', sold_at: null, created_at: r.created_at ?? '',
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function check(res: { data: any; error: { message: string } | null }): any {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

function supabaseBackend(sb: SupabaseClient): Backend {
  return {
    async currentUser() {
      // getSession reads the saved session on the device (no network round trip);
      // the database still verifies the token on every query.
      const { data } = await sb.auth.getSession()
      const u = data.session?.user
      return u ? { id: u.id, email: u.email ?? '' } : null
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb())
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new Error(error.message)
    },
    async signUp(email, password) {
      const { error } = await sb.auth.signUp({ email, password })
      if (error) throw new Error(error.message)
    },
    async signOut() { await sb.auth.signOut() },

    async acceptInvites() { return check(await sb.rpc('accept_invites')) as number },
    async createOrganization(name, displayName) {
      return check(await sb.rpc('create_organization', { p_name: name, p_display_name: displayName })) as string
    },
    async myMemberships() {
      const u = await this.currentUser()
      if (!u) return []
      return check(await sb.from('memberships').select('*, organization:organizations(*)')
        .eq('user_id', u.id).eq('active', true)) as never
    },
    async members(orgId) {
      return check(await sb.from('memberships').select('*').eq('org_id', orgId).order('display_name'))
    },
    async updateMember(orgId, userId, patch) {
      check(await sb.from('memberships').update(patch).eq('org_id', orgId).eq('user_id', userId))
    },
    async invites(orgId) {
      return check(await sb.from('invites').select('*').eq('org_id', orgId).order('created_at', { ascending: false }))
    },
    async invite(orgId, email, role, name) {
      const { data, error } = await sb.functions.invoke('invite-member', {
        body: { org_id: orgId, email, role, display_name: name, redirect_to: APP_URL },
      })
      if (error) {
        let msg = error.message
        try { msg = (await (error as { context?: Response }).context?.json())?.error ?? msg } catch { /* keep */ }
        throw new Error(msg)
      }
      return data as InviteResult
    },
    async sendPasswordReset(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: APP_URL })
      if (error) throw new Error(error.message)
    },
    async setPassword(password) {
      const { error } = await sb.auth.updateUser({ password })
      if (error) throw new Error(error.message)
    },
    async ready() { await sb.auth.getSession() },
    async deleteInvite(id) { check(await sb.from('invites').delete().eq('id', id)) },
    async updateOrg(orgId, patch) { check(await sb.from('organizations').update(patch).eq('id', orgId)) },

    async leads(orgId) {
      return check(await sb.from('leads').select('*').eq('org_id', orgId).order('created_at', { ascending: false }))
    },
    async crewJobs(orgId) {
      const rows = check(await sb.rpc('crew_jobs', { p_org: orgId })) as Partial<Lead>[]
      return rows.map(r => crewLead(r))
    },
    async createLead(lead) { return check(await sb.from('leads').insert(lead).select().single()) },
    async updateLead(id, patch) { check(await sb.from('leads').update(patch).eq('id', id)) },
    async deleteLead(id) { check(await sb.from('leads').delete().eq('id', id)) },

    async followups(orgId) {
      return check(await sb.from('followups').select('*').eq('org_id', orgId).order('due_on'))
    },
    async completeFollowup(id, outcome) {
      const u = await this.currentUser()
      check(await sb.from('followups').update({ done_at: new Date().toISOString(), done_by: u?.id, outcome }).eq('id', id))
    },
    async addFollowup(f) { check(await sb.from('followups').insert(f)) },

    async activities(leadId) {
      return check(await sb.from('activities').select('*').eq('lead_id', leadId).order('created_at', { ascending: false }))
    },
    async addNote(orgId, leadId, body) {
      check(await sb.from('activities').insert({ org_id: orgId, lead_id: leadId, kind: 'note', body }))
    },

    async photos(leadId) {
      const rows: Photo[] = check(await sb.from('photos').select('*').eq('lead_id', leadId).order('created_at', { ascending: false }))
      if (!rows.length) return rows
      const { data } = await sb.storage.from('job-photos').createSignedUrls(rows.map(r => r.storage_path), 3600)
      return rows.map((r, i) => ({ ...r, url: data?.[i]?.signedUrl ?? undefined }))
    },
    async uploadPhoto(orgId, leadId, file, phase, caption) {
      const ext = file.name.split('.').pop() || 'jpg'
      const path = `${orgId}/${leadId}/${crypto.randomUUID()}.${ext}`
      const { error } = await sb.storage.from('job-photos').upload(path, file, { contentType: file.type })
      if (error) throw new Error(error.message)
      check(await sb.from('photos').insert({ org_id: orgId, lead_id: leadId, storage_path: path, phase, caption: caption || null }))
    },

    async payments(orgId) {
      return check(await sb.from('payments').select('*').eq('org_id', orgId).order('received_on', { ascending: false }))
    },
    async addPayment(p) { check(await sb.from('payments').insert({ ...p, note: p.note || null })) },

    async assignments(orgId) { return check(await sb.from('job_assignments').select('*').eq('org_id', orgId)) },
    async assign(a) { check(await sb.from('job_assignments').upsert(a)) },
    async unassign(leadId, userId) {
      check(await sb.from('job_assignments').delete().eq('lead_id', leadId).eq('user_id', userId))
    },
    async setPaidOut(leadId, userId, paid) {
      check(await sb.from('job_assignments').update({ paid_out: paid }).eq('lead_id', leadId).eq('user_id', userId))
    },

    async jobSteps(orgId) { return check(await sb.from('job_steps').select('*').eq('org_id', orgId)) },
    async setStep(orgId, leadId, key, patch) {
      const u = await this.currentUser()
      const row: Record<string, unknown> = { org_id: orgId, lead_id: leadId, step_key: key }
      if (patch.done !== undefined) { row.done_at = patch.done ? new Date().toISOString() : null; row.done_by = patch.done ? u?.id : null }
      if (patch.note !== undefined) row.note = patch.note
      check(await sb.from('job_steps').upsert(row, { onConflict: 'lead_id,step_key' }))
    },
    async jobCosts(orgId) {
      const rows = check(await sb.from('job_costs').select('*').eq('org_id', orgId).order('created_at', { ascending: false }))
      return (rows as JobCost[]).map(r => ({ ...r, amount: Number(r.amount) }))
    },
    async addCost(c, receipt) {
      let receipt_path: string | null = null
      if (receipt) {
        const ext = receipt.name.split('.').pop() || 'jpg'
        receipt_path = `${c.org_id}/${c.lead_id}/receipts/${crypto.randomUUID()}.${ext}`
        const { error } = await sb.storage.from('job-photos').upload(receipt_path, receipt, { contentType: receipt.type })
        if (error) throw new Error(error.message)
      }
      check(await sb.from('job_costs').insert({ ...c, receipt_path }))
    },
    async updateCost(id, patch) { check(await sb.from('job_costs').update(patch).eq('id', id)) },
    async deleteCost(id) { check(await sb.from('job_costs').delete().eq('id', id)) },
    async receiptUrl(path) {
      const { data } = await sb.storage.from('job-photos').createSignedUrl(path, 3600)
      return data?.signedUrl ?? null
    },

    async setAvatar(userId, photo) {
      let path: string | null = null
      if (photo) {
        path = `${userId}/${crypto.randomUUID()}.jpg`
        const { error } = await sb.storage.from('avatars').upload(path, photo, { contentType: 'image/jpeg' })
        if (error) throw new Error(error.message)
      }
      check(await sb.rpc('set_my_avatar', { p_path: path }))
    },
    avatarUrl(path) {
      return path ? sb.storage.from('avatars').getPublicUrl(path).data.publicUrl : null
    },

    async splits(orgId) {
      const rows = check(await sb.from('lead_splits').select('lead_id, user_id, share').eq('org_id', orgId)) as LeadSplit[]
      return rows.map(r => ({ ...r, share: Number(r.share) }))
    },
    async setSplits(orgId, leadId, rows) {
      check(await sb.from('lead_splits').delete().eq('lead_id', leadId))
      if (rows.length) check(await sb.from('lead_splits').insert(rows.map(r => ({ ...r, lead_id: leadId, org_id: orgId }))))
    },
  }
}

export const api: Backend = DEMO ? demoBackend() : supabaseBackend(createClient(url!, key!, { auth: { detectSessionInUrl: true, flowType: 'implicit' } }))
