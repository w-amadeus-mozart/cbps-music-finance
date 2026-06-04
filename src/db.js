/**
 * db.js — all Supabase data access in one place.
 * Each function returns plain objects matching the shape the UI expects.
 */
import { supabase } from './supabase.js'

// ── helpers ───────────────────────────────────────────────────
function check(error, label) {
  if (error) { console.error(label, error); throw error }
}

// ── TEACHERS ─────────────────────────────────────────────────
export async function fetchTeachers() {
  const { data, error } = await supabase
    .from('teachers')
    .select('*')
    .order('name')
  check(error, 'fetchTeachers')
  return data.map(row => ({
    id: row.id,
    name: row.name,
    instrument: row.instrument ?? '',
    ratePerHour: Number(row.rate_per_hour),
    adminRatePerHour: Number(row.admin_rate_per_hour),
    type: row.type,
  }))
}

export async function upsertTeacher(t) {
  const { error } = await supabase.from('teachers').upsert({
    id: t.id,
    name: t.name,
    instrument: t.instrument,
    rate_per_hour: t.ratePerHour,
    admin_rate_per_hour: t.adminRatePerHour,
    type: t.type,
  })
  check(error, 'upsertTeacher')
}

export async function deleteTeacher(id) {
  const { error } = await supabase.from('teachers').delete().eq('id', id)
  check(error, 'deleteTeacher')
}

// ── TERMS ────────────────────────────────────────────────────
export async function fetchTerms() {
  const { data, error } = await supabase
    .from('terms')
    .select('*')
    .order('year').order('name')
  check(error, 'fetchTerms')
  return data.map(row => ({
    id: row.id,
    name: row.name,
    year: row.year,
    startDate: row.start_date ?? '',
    endDate: row.end_date ?? '',
  }))
}

export async function upsertTerm(t) {
  const { error } = await supabase.from('terms').upsert({
    id: t.id,
    name: t.name,
    year: t.year,
    start_date: t.startDate || null,
    end_date: t.endDate || null,
  })
  check(error, 'upsertTerm')
}

export async function deleteTerm(id) {
  const { error } = await supabase.from('terms').delete().eq('id', id)
  check(error, 'deleteTerm')
}

// ── FEE STRUCTURE ────────────────────────────────────────────
export async function fetchFeeStructure() {
  const { data, error } = await supabase
    .from('fee_structure')
    .select('*')
    .eq('id', 1)
    .single()
  check(error, 'fetchFeeStructure')
  return {
    individual30: Number(data.individual30),
    individual45: Number(data.individual45),
    individual60: Number(data.individual60),
    group: Number(data.group),
  }
}

export async function saveFeeStructure(fs) {
  const { error } = await supabase.from('fee_structure').upsert({
    id: 1,
    individual30: fs.individual30,
    individual45: fs.individual45,
    individual60: fs.individual60,
    group: fs.group,
    updated_at: new Date().toISOString(),
  })
  check(error, 'saveFeeStructure')
}

// ── INCOME ENTRIES ───────────────────────────────────────────
export async function fetchIncomeEntries(termId) {
  const { data, error } = await supabase
    .from('income_entries')
    .select('*')
    .eq('term_id', termId)
    .order('created_at')
  check(error, 'fetchIncomeEntries')
  return data.map(row => ({
    id: row.id,
    termId: row.term_id,
    teacherId: row.teacher_id,
    student: row.student ?? '',
    type: row.type ?? '',
    duration: row.duration ?? '',
    lessons: row.lessons ?? 0,
    groupSize: row.group_size ?? 1,
    fee: Number(row.fee),
    paid: row.paid,
  }))
}

export async function insertIncomeEntry(e) {
  const { error } = await supabase.from('income_entries').insert({
    id: e.id,
    term_id: e.termId,
    teacher_id: e.teacherId,
    student: e.student,
    type: e.type,
    duration: e.duration,
    lessons: e.lessons,
    group_size: e.groupSize,
    fee: e.fee,
    paid: e.paid,
  })
  check(error, 'insertIncomeEntry')
}

export async function deleteIncomeEntry(id) {
  const { error } = await supabase.from('income_entries').delete().eq('id', id)
  check(error, 'deleteIncomeEntry')
}

// ── EXPENSE ENTRIES ──────────────────────────────────────────
export async function fetchExpenseEntries(termId) {
  const { data, error } = await supabase
    .from('expense_entries')
    .select('*')
    .eq('term_id', termId)
    .order('created_at')
  check(error, 'fetchExpenseEntries')
  return data.map(row => ({
    id: row.id,
    termId: row.term_id,
    teacherId: row.teacher_id,
    period: row.period ?? '',
    type: row.type ?? '',
    desc: row.description ?? '',
    hours: Number(row.hours),
    rate: Number(row.rate),
    amount: Number(row.amount),
    source: row.source ?? '',
  }))
}

export async function insertExpenseEntry(e) {
  const { error } = await supabase.from('expense_entries').insert({
    id: e.id,
    term_id: e.termId,
    teacher_id: e.teacherId,
    period: e.period,
    type: e.type,
    description: e.desc,
    hours: e.hours,
    rate: e.rate,
    amount: e.amount,
    source: e.source ?? '',
  })
  check(error, 'insertExpenseEntry')
}

export async function deleteExpenseEntry(id) {
  const { error } = await supabase.from('expense_entries').delete().eq('id', id)
  check(error, 'deleteExpenseEntry')
}
