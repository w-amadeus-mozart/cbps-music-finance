/**
 * main.js — App entry point.
 * Handles auth gate, data loading, and wires up all tab modules.
 */
import { initAuth, signIn, signOut } from './auth.js'
import {
  fetchTeachers, upsertTeacher, deleteTeacher,
  fetchTerms, upsertTerm, deleteTerm,
  fetchFeeStructure, saveFeeStructure as dbSaveFeeStructure,
  fetchIncomeEntries, insertIncomeEntry, deleteIncomeEntry,
  fetchExpenseEntries, insertExpenseEntry, deleteExpenseEntry,
} from './db.js'

// ── Shared state (loaded once after login) ────────────────────
export let D = {
  teachers: [],
  terms: [],
  feeStructure: { individual30: 1960, individual45: 2940, individual60: 3920, group: 980 },
  // income/expense loaded per-term on demand
}

export function uid() { return 'x' + Math.random().toString(36).substr(2, 9) }
export function fmt(n) {
  return 'R ' + Number(n || 0).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
export function typeLabel(t) {
  const m = {
    individual_30: 'Ind. 30min', individual_45: 'Ind. 45min', individual_60: 'Ind. 60min',
    group: 'Group', class_music: 'Class Music', choir: 'Choir/Ensemble',
    lesson: 'Lesson', admin: 'Admin', other: 'Other',
  }
  return m[t] || t
}
export function teacherName(id) {
  const t = D.teachers.find(t => t.id === id)
  return t ? t.name : 'Unknown'
}
export function fmtDate(d) {
  if (!d) return ''
  const p = d.split('-')
  return `${p[2]}/${p[1]}/${p[0]}`
}

// ── Load all shared data after login ─────────────────────────
async function loadAll() {
  const [teachers, terms, feeStructure] = await Promise.all([
    fetchTeachers(),
    fetchTerms(),
    fetchFeeStructure(),
  ])
  D.teachers = teachers
  D.terms = terms
  D.feeStructure = feeStructure
}

// ── Tab routing ───────────────────────────────────────────────
window.showTab = function (el) {
  if (typeof el === 'string') el = document.querySelector(`[data-tab="${el}"]`)
  document.querySelectorAll('[id^="tab-"]').forEach(t => t.style.display = 'none')
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'))
  const name = el.dataset.tab
  document.getElementById('tab-' + name).style.display = 'block'
  el.classList.add('active')
  populateTermSelects()
  if (name === 'dashboard') renderDashboard()
  if (name === 'teachers') renderTeachers()
  if (name === 'income') renderIncome()
  if (name === 'expenses') renderExpenses()
  if (name === 'upload') renderUploadStep1()
  if (name === 'settings') renderSettings()
}

// ── Term selects ──────────────────────────────────────────────
export function populateTermSelects() {
  ;['dash-term', 'income-term', 'expense-term'].forEach(id => {
    const el = document.getElementById(id)
    if (!el) return
    const cur = el.value
    el.innerHTML = D.terms.map(t =>
      `<option value="${t.id}">${t.name} ${t.year}${t.startDate ? ' (' + fmtDate(t.startDate) + ')' : ''}</option>`
    ).join('')
    if (cur && D.terms.find(t => t.id === cur)) el.value = cur
  })
}

// ── DASHBOARD ────────────────────────────────────────────────
async function renderDashboard() {
  populateTermSelects()
  const termId = document.getElementById('dash-term').value || D.terms[0]?.id
  const term = D.terms.find(t => t.id === termId)
  document.getElementById('dash-term-dates').textContent =
    term?.startDate ? `${fmtDate(term.startDate)} – ${fmtDate(term.endDate)}` : ''

  const [inc, exp] = await Promise.all([
    fetchIncomeEntries(termId),
    fetchExpenseEntries(termId),
  ])

  const totalInc = inc.reduce((s, e) => s + (e.fee || 0), 0)
  const paidInc = inc.filter(e => e.paid === 'paid').reduce((s, e) => s + (e.fee || 0), 0)
  const totalExp = exp.reduce((s, e) => s + (e.amount || 0), 0)
  const net = totalInc - totalExp

  document.getElementById('d-income').textContent = fmt(totalInc)
  document.getElementById('d-income-sub').textContent = `Paid: ${fmt(paidInc)} · Outstanding: ${fmt(totalInc - paidInc)}`
  document.getElementById('d-expense').textContent = fmt(totalExp)
  document.getElementById('d-expense-sub').textContent = exp.length + ' expense entries'
  document.getElementById('d-profit').textContent = fmt(net)
  document.getElementById('d-profit').className = 'value ' + (net >= 0 ? 'positive' : 'negative')
  document.getElementById('d-profit-sub').textContent = net >= 0 ? '▲ Surplus' : '▼ Deficit'

  const byT = {}
  inc.forEach(e => {
    const n = teacherName(e.teacherId)
    if (!byT[n]) byT[n] = { c: 0, t: 0, p: 0 }
    byT[n].c++; byT[n].t += e.fee || 0
    if (e.paid === 'paid') byT[n].p += e.fee || 0
  })
  document.getElementById('d-income-table').innerHTML =
    Object.entries(byT).sort((a, b) => b[1].t - a[1].t).map(([n, d]) =>
      `<tr><td><strong>${n}</strong></td><td>${d.c}</td><td>${fmt(d.t)}</td>
       <td><span class="badge badge-paid">${fmt(d.p)}</span></td>
       <td><span class="badge badge-unpaid">${fmt(d.t - d.p)}</span></td></tr>`
    ).join('') || `<tr><td colspan="5" class="empty">No income entries</td></tr>`

  const byTE = {}
  exp.forEach(e => {
    const n = teacherName(e.teacherId)
    if (!byTE[n]) byTE[n] = { types: new Set(), h: 0, t: 0 }
    byTE[n].types.add(typeLabel(e.type)); byTE[n].h += e.hours || 0; byTE[n].t += e.amount || 0
  })
  document.getElementById('d-expense-table').innerHTML =
    Object.entries(byTE).sort((a, b) => b[1].t - a[1].t).map(([n, d]) =>
      `<tr><td><strong>${n}</strong></td><td style="font-size:12px;">${[...d.types].join(', ')}</td>
       <td>${d.h.toFixed(1)}h</td><td>${fmt(d.t)}</td></tr>`
    ).join('') || `<tr><td colspan="4" class="empty">No expense entries</td></tr>`
}
window.renderDashboard = renderDashboard

// ── TEACHERS ─────────────────────────────────────────────────
function renderTeachers() {
  document.getElementById('teachers-table').innerHTML = D.teachers.map(t => `
    <tr>
      <td><strong>${t.name}</strong></td>
      <td style="color:#666;">${t.instrument}</td>
      <td>${t.ratePerHour ? fmt(t.ratePerHour) + '/hr' : '—'}</td>
      <td>${t.adminRatePerHour ? fmt(t.adminRatePerHour) + '/hr' : '—'}</td>
      <td><span class="badge ${t.type === 'internal' ? 'badge-internal' : 'badge-external'}">${t.type === 'internal' ? 'Internal' : 'External'}</span></td>
      <td style="display:flex;gap:6px;">
        <button class="btn btn-edit" onclick="openTeacherModal('${t.id}')">Edit</button>
        <button class="btn btn-danger" onclick="handleDeleteTeacher('${t.id}')">Del</button>
      </td>
    </tr>`).join('')
}

window.openTeacherModal = function (id) {
  document.getElementById('teacher-modal-title').textContent = id ? 'Edit Teacher' : 'Add Teacher'
  document.getElementById('t-id').value = id || ''
  const t = id ? D.teachers.find(x => x.id === id) : {}
  document.getElementById('t-name').value = t.name || ''
  document.getElementById('t-instrument').value = t.instrument || ''
  document.getElementById('t-rate').value = t.ratePerHour || ''
  document.getElementById('t-admin').value = t.adminRatePerHour || 0
  document.getElementById('t-type').value = t.type || 'external'
  document.getElementById('modal-teacher').classList.add('active')
}

window.saveTeacher = async function () {
  const id = document.getElementById('t-id').value
  const obj = {
    id: id || uid(),
    name: document.getElementById('t-name').value.trim(),
    instrument: document.getElementById('t-instrument').value.trim(),
    ratePerHour: parseFloat(document.getElementById('t-rate').value) || 0,
    adminRatePerHour: parseFloat(document.getElementById('t-admin').value) || 0,
    type: document.getElementById('t-type').value,
  }
  if (!obj.name) { alert('Enter a name.'); return }
  await upsertTeacher(obj)
  D.teachers = await fetchTeachers()
  closeModal('modal-teacher')
  renderTeachers()
}

window.handleDeleteTeacher = async function (id) {
  if (!confirm('Delete teacher?')) return
  await deleteTeacher(id)
  D.teachers = await fetchTeachers()
  renderTeachers()
}

// ── INCOME ───────────────────────────────────────────────────
async function renderIncome() {
  const termId = document.getElementById('income-term').value
  const entries = await fetchIncomeEntries(termId)
  const total = entries.reduce((s, e) => s + (e.fee || 0), 0)
  document.getElementById('income-table').innerHTML = entries.length
    ? entries.map(e => `
      <tr>
        <td>${teacherName(e.teacherId)}</td>
        <td><strong>${e.student}</strong></td>
        <td style="font-size:12px;">${typeLabel(e.type)}</td>
        <td>${e.duration || '—'}</td>
        <td>${e.lessons || '—'}</td>
        <td><strong>${fmt(e.fee)}</strong></td>
        <td><span class="badge ${e.paid === 'paid' ? 'badge-paid' : 'badge-unpaid'}">${e.paid === 'paid' ? 'Paid' : 'Unpaid'}</span></td>
        <td><button class="btn btn-danger" onclick="handleDeleteIncome('${e.id}')">✕</button></td>
      </tr>`).join('')
    : `<tr><td colspan="8" class="empty">No income entries. Click "+ Add Entry".</td></tr>`
  document.getElementById('income-total').textContent = fmt(total)
}
window.renderIncome = renderIncome

window.openIncomeModal = function () {
  document.getElementById('i-teacher').innerHTML = D.teachers.map(t => `<option value="${t.id}">${t.name}</option>`).join('')
  document.getElementById('i-student').value = ''
  document.getElementById('i-type').value = 'individual_30'
  document.getElementById('i-lessons').value = 8
  document.getElementById('i-paid').value = 'unpaid'
  document.getElementById('group-size-row').style.display = 'none'
  updateFeeCalc()
  document.getElementById('modal-income').classList.add('active')
}

window.updateFeeCalc = function () {
  const type = document.getElementById('i-type').value
  const lessons = parseInt(document.getElementById('i-lessons').value) || 8
  document.getElementById('group-size-row').style.display = type === 'group' ? 'block' : 'none'
  const fs = D.feeStructure; let fee = 0
  if (type === 'individual_30') fee = fs.individual30 * (lessons / 8)
  else if (type === 'individual_45') fee = fs.individual45 * (lessons / 8)
  else if (type === 'individual_60') fee = fs.individual60 * (lessons / 8)
  else if (type === 'group') fee = fs.group * (lessons / 8)
  if (fee > 0) document.getElementById('i-fee').value = Math.round(fee * 100) / 100
}

window.saveIncome = async function () {
  const termId = document.getElementById('income-term').value
  if (!termId) { alert('Select a term.'); return }
  const type = document.getElementById('i-type').value
  const lessons = parseInt(document.getElementById('i-lessons').value) || 8
  let duration = ''
  if (type === 'individual_30' || type === 'group') duration = '30 min'
  else if (type === 'individual_45') duration = '45 min'
  else if (type === 'individual_60') duration = '60 min'
  const entry = {
    id: uid(), termId,
    teacherId: document.getElementById('i-teacher').value,
    student: document.getElementById('i-student').value.trim() || '(no name)',
    type, duration, lessons,
    groupSize: type === 'group' ? parseInt(document.getElementById('i-groupsize').value) || 2 : 1,
    fee: parseFloat(document.getElementById('i-fee').value) || 0,
    paid: document.getElementById('i-paid').value,
  }
  await insertIncomeEntry(entry)
  closeModal('modal-income')
  await renderIncome()
}

window.handleDeleteIncome = async function (id) {
  if (!confirm('Remove entry?')) return
  await deleteIncomeEntry(id)
  await renderIncome()
}

// ── EXPENSES ─────────────────────────────────────────────────
async function renderExpenses() {
  const termId = document.getElementById('expense-term').value
  const entries = await fetchExpenseEntries(termId)
  const total = entries.reduce((s, e) => s + (e.amount || 0), 0)
  document.getElementById('expense-table').innerHTML = entries.length
    ? entries.map(e => `
      <tr>
        <td>${teacherName(e.teacherId)}</td>
        <td style="font-size:12px;color:#888;">${e.period || '—'}</td>
        <td style="font-size:12px;">${typeLabel(e.type)}</td>
        <td>${e.desc}</td>
        <td>${e.hours || '—'}${e.hours ? 'h' : ''}</td>
        <td>${e.rate ? fmt(e.rate) : '—'}</td>
        <td><strong>${fmt(e.amount)}</strong></td>
        <td><button class="btn btn-danger" onclick="handleDeleteExpense('${e.id}')">✕</button></td>
      </tr>`).join('')
    : `<tr><td colspan="8" class="empty">No expense entries. Add manually or use Upload Invoice.</td></tr>`
  document.getElementById('expense-total').textContent = fmt(total)
}
window.renderExpenses = renderExpenses

window.openExpenseModal = function () {
  const ext = D.teachers.filter(t => t.type === 'external')
  document.getElementById('e-teacher').innerHTML = ext.map(t => `<option value="${t.id}">${t.name}</option>`).join('')
  document.getElementById('e-type').value = 'lesson'
  document.getElementById('e-desc').value = ''
  document.getElementById('e-hours').value = ''
  document.getElementById('e-amount').value = ''
  document.getElementById('e-period').value = ''
  updateExpenseRate()
  document.getElementById('modal-expense').classList.add('active')
}

window.updateExpenseRate = function () {
  const tid = document.getElementById('e-teacher').value
  const type = document.getElementById('e-type').value
  const t = D.teachers.find(x => x.id === tid)
  if (!t) return
  document.getElementById('e-rate').value = type === 'admin' ? t.adminRatePerHour : t.ratePerHour
  calcExpenseAmount()
}

window.calcExpenseAmount = function () {
  const h = parseFloat(document.getElementById('e-hours').value) || 0
  const r = parseFloat(document.getElementById('e-rate').value) || 0
  document.getElementById('e-amount').value = (h * r).toFixed(2)
}

window.saveExpense = async function () {
  const termId = document.getElementById('expense-term').value
  if (!termId) { alert('Select a term.'); return }
  const entry = {
    id: uid(), termId,
    teacherId: document.getElementById('e-teacher').value,
    period: document.getElementById('e-period').value.trim(),
    type: document.getElementById('e-type').value,
    desc: document.getElementById('e-desc').value.trim() || '—',
    hours: parseFloat(document.getElementById('e-hours').value) || 0,
    rate: parseFloat(document.getElementById('e-rate').value) || 0,
    amount: parseFloat(document.getElementById('e-amount').value) || 0,
  }
  await insertExpenseEntry(entry)
  closeModal('modal-expense')
  await renderExpenses()
}

window.handleDeleteExpense = async function (id) {
  if (!confirm('Remove entry?')) return
  await deleteExpenseEntry(id)
  await renderExpenses()
}

// ── SETTINGS ─────────────────────────────────────────────────
function renderSettings() {
  const fs = D.feeStructure
  document.getElementById('fs-ind30').value = fs.individual30
  document.getElementById('fs-ind45').value = fs.individual45
  document.getElementById('fs-ind60').value = fs.individual60
  document.getElementById('fs-group').value = fs.group
  document.getElementById('terms-table').innerHTML = D.terms.map(t => `
    <tr>
      <td>${t.name}</td><td>${t.year}</td>
      <td>${t.startDate ? fmtDate(t.startDate) : '—'}</td>
      <td>${t.endDate ? fmtDate(t.endDate) : '—'}</td>
      <td><button class="btn btn-danger" onclick="handleDeleteTerm('${t.id}')">Del</button></td>
    </tr>`).join('')
  renderTermDates()
}

function renderTermDates() {
  document.getElementById('term-dates-grid').innerHTML = D.terms.map(t => `
    <div class="term-date-card">
      <h4>${t.name} ${t.year}</h4>
      <div class="term-dates-row">
        <div class="form-group"><label>Start Date</label>
          <input type="date" value="${t.startDate || ''}" onchange="handleTermDateChange('${t.id}','startDate',this.value)">
        </div>
        <div class="form-group"><label>End Date</label>
          <input type="date" value="${t.endDate || ''}" onchange="handleTermDateChange('${t.id}','endDate',this.value)">
        </div>
      </div>
    </div>`).join('')
}

window.handleTermDateChange = async function (id, field, val) {
  const t = D.terms.find(t => t.id === id)
  if (!t) return
  t[field] = val
  await upsertTerm(t)
  populateTermSelects()
}

window.saveFeeStructure = async function () {
  D.feeStructure = {
    individual30: parseFloat(document.getElementById('fs-ind30').value) || 0,
    individual45: parseFloat(document.getElementById('fs-ind45').value) || 0,
    individual60: parseFloat(document.getElementById('fs-ind60').value) || 0,
    group: parseFloat(document.getElementById('fs-group').value) || 0,
  }
  await dbSaveFeeStructure(D.feeStructure)
}

window.addTerm = async function () {
  const name = prompt('Term name (e.g. Term 1):', 'Term 1'); if (!name) return
  const year = prompt('Year:', '2026'); if (!year) return
  const t = { id: uid(), name: name.trim(), year: parseInt(year), startDate: '', endDate: '' }
  await upsertTerm(t)
  D.terms = await fetchTerms()
  renderSettings()
  populateTermSelects()
}

window.handleDeleteTerm = async function (id) {
  if (!confirm('Delete term and all its entries?')) return
  await deleteTerm(id)
  D.terms = await fetchTerms()
  renderSettings()
  populateTermSelects()
}

// ── UPLOAD INVOICE ────────────────────────────────────────────
let extractedPdfText = ''
let uploadedFileName = ''
let selectedUploadTermId = ''

function renderUploadStep1() {
  const picker = document.getElementById('upload-term-picker')
  picker.innerHTML = D.terms.map(t => `
    <div class="term-pick-btn ${selectedUploadTermId === t.id ? 'selected' : ''}"
         onclick="selectUploadTerm('${t.id}')">
      <div class="tp-label">${t.name}</div>
      <div class="tp-year">${t.year}</div>
      ${t.startDate ? `<div class="tp-dates">${fmtDate(t.startDate)}<br>→ ${fmtDate(t.endDate)}</div>` : ''}
    </div>`).join('')

  const teacherSel = document.getElementById('upload-teacher-pre')
  const cur = teacherSel.value
  teacherSel.innerHTML = '<option value="">— auto-detect from PDF —</option>'
    + D.teachers.filter(t => t.type === 'external').map(t => `<option value="${t.id}">${t.name}</option>`).join('')
  if (cur) teacherSel.value = cur
  updateDropZoneState()
}
window.renderUploadStep1 = renderUploadStep1

window.selectUploadTerm = function (termId) {
  selectedUploadTermId = termId
  document.querySelectorAll('.term-pick-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.getAttribute('onclick').includes(`'${termId}'`))
  })
  updateDropZoneState()
}

function updateDropZoneState() {
  const dz = document.getElementById('drop-zone')
  const heading = document.getElementById('drop-zone-heading')
  if (selectedUploadTermId) {
    dz.classList.remove('disabled')
    const term = D.terms.find(t => t.id === selectedUploadTermId)
    heading.textContent = `Drop ${term ? term.name + ' ' : ''}invoice PDF here or click to browse`
  } else {
    dz.classList.add('disabled')
    heading.textContent = 'Select a term above to enable upload'
  }
}

window.resetUpload = function () {
  document.getElementById('upload-step-1').style.display = 'block'
  document.getElementById('upload-step-2').style.display = 'none'
  document.getElementById('upload-step-3').style.display = 'none'
  document.getElementById('invoice-file').value = ''
  extractedPdfText = ''; uploadedFileName = ''
  document.getElementById('drop-zone').classList.remove('drag-over')
  renderUploadStep1()
}

window.handleDragOver = function (e) {
  e.preventDefault()
  if (!selectedUploadTermId) return
  document.getElementById('drop-zone').classList.add('drag-over')
}
window.handleDragLeave = function (e) { document.getElementById('drop-zone').classList.remove('drag-over') }
window.handleDrop = function (e) {
  e.preventDefault()
  document.getElementById('drop-zone').classList.remove('drag-over')
  if (!selectedUploadTermId) return
  const file = e.dataTransfer.files[0]
  if (file && file.type === 'application/pdf') processInvoicePdf(file)
  else alert('Please drop a PDF file.')
}
window.handleFileSelect = function (e) {
  const file = e.target.files[0]; if (file) processInvoicePdf(file)
}

async function processInvoicePdf(file) {
  if (!selectedUploadTermId) { alert('Please select a term first.'); return }
  uploadedFileName = file.name
  document.getElementById('upload-filename').textContent = file.name
  const term = D.terms.find(t => t.id === selectedUploadTermId)
  document.getElementById('step2-term-label').textContent = term ? `${term.name} ${term.year}` : '—'
  document.getElementById('step2-term-dates').textContent =
    term?.startDate ? `${fmtDate(term.startDate)} – ${fmtDate(term.endDate)}` : ''
  document.getElementById('u-term').value = selectedUploadTermId
  document.getElementById('upload-step-1').style.display = 'none'
  document.getElementById('upload-step-2').style.display = 'block'
  document.getElementById('extracted-text').textContent = 'Extracting text from PDF…'

  try {
    const pdfjsLib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib
    const arrayBuffer = await file.arrayBuffer()
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
    let fullText = ''
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      fullText += content.items.map(item => item.str).join(' ') + '\n'
    }
    extractedPdfText = fullText
    document.getElementById('extracted-text').textContent =
      fullText.substring(0, 1500) + (fullText.length > 1500 ? '\n…(truncated)' : '')
    autoDetectInvoice(fullText)
  } catch (err) {
    document.getElementById('extracted-text').textContent =
      'Could not extract text automatically. Fill in the details manually.\n\nError: ' + err.message
    autoDetectInvoice('')
  }
}

function autoDetectInvoice(text) {
  const t = text.toUpperCase()
  const preselectedId = document.getElementById('upload-teacher-pre').value
  let matched = preselectedId ? D.teachers.find(t => t.id === preselectedId) : null
  if (!matched) {
    for (const teacher of D.teachers) {
      const parts = teacher.name.toUpperCase().split(' ')
      if (parts.some(p => p.length > 3 && t.includes(p))) { matched = teacher; break }
    }
  }
  const teacherSel = document.getElementById('u-teacher')
  teacherSel.innerHTML = D.teachers.filter(t => t.type === 'external')
    .map(t => `<option value="${t.id}">${t.name}</option>`).join('')
  if (matched) { teacherSel.value = matched.id; document.getElementById('teacher-detected').style.display = 'inline' }
  else { document.getElementById('teacher-detected').style.display = 'none' }

  const amounts = []; const amtRegex = /R\s*([\d\s,]+\.?\d{0,2})/gi; let m
  while ((m = amtRegex.exec(text)) !== null) {
    const val = parseFloat(m[1].replace(/[\s,]/g, ''))
    if (!isNaN(val) && val > 100) amounts.push(val)
  }
  const maxAmount = amounts.length ? Math.max(...amounts) : 0
  if (maxAmount > 0) { document.getElementById('u-total').value = maxAmount.toFixed(2); document.getElementById('total-detected').style.display = 'inline' }
  else { document.getElementById('total-detected').style.display = 'none' }

  const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
  let detectedMonth = ''
  for (const mo of months) { if (t.includes(mo)) { detectedMonth = mo.charAt(0) + mo.slice(1).toLowerCase(); break } }
  const yearMatch = text.match(/202[0-9]/); const year = yearMatch ? yearMatch[0] : '2026'
  document.getElementById('u-period').value = detectedMonth ? detectedMonth + ' ' + year : ''

  document.getElementById('line-items-container').innerHTML = ''
  addLineItem((matched ? matched.name + ' ' : '') + (document.getElementById('u-period').value || ''), 'lesson', '', maxAmount || '')
  updateLineItemsSum()
}

window.addLineItem = function (desc = '', type = 'lesson', hours = '', amount = '') {
  const container = document.getElementById('line-items-container')
  const id = 'li_' + uid()
  const typeOptions = ['lesson', 'admin', 'class_music', 'choir', 'other']
    .map(v => `<option value="${v}" ${v === type ? 'selected' : ''}>${typeLabel(v)}</option>`).join('')
  const div = document.createElement('div')
  div.className = 'line-item-row'; div.id = id
  div.innerHTML = `
    <input type="text" placeholder="Description" value="${desc}" oninput="updateLineItemsSum()">
    <select onchange="updateLineItemsSum()">${typeOptions}</select>
    <input type="number" placeholder="Hours" value="${hours}" step="0.5" oninput="updateLineItemsSum()">
    <input type="number" placeholder="Amount" value="${amount}" step="0.01" oninput="updateLineItemsSum()">
    <button class="btn btn-danger" onclick="removeLineItem('${id}')">✕</button>`
  container.appendChild(div)
  updateLineItemsSum()
}

window.removeLineItem = function (id) {
  const el = document.getElementById(id); if (el) el.remove(); updateLineItemsSum()
}

window.updateLineItemsSum = function () {
  let sum = 0
  document.querySelectorAll('#line-items-container .line-item-row').forEach(row => {
    const val = parseFloat(row.querySelectorAll('input')[2]?.value || 0)
    if (!isNaN(val)) sum += val
  })
  const invoiceTotal = parseFloat(document.getElementById('u-total').value) || 0
  document.getElementById('line-items-sum').textContent = fmt(sum)
  document.getElementById('line-items-invoice').textContent = fmt(invoiceTotal)
  const matchEl = document.getElementById('line-items-match')
  if (invoiceTotal > 0) {
    const diff = Math.abs(sum - invoiceTotal)
    matchEl.innerHTML = diff < 0.01
      ? '<span style="color:#27ae60;">✓ Totals match</span>'
      : `<span style="color:#e74c3c;">⚠ Difference: ${fmt(diff)}</span>`
  } else { matchEl.textContent = '' }
}

window.saveInvoice = async function () {
  const termId = document.getElementById('u-term').value || selectedUploadTermId
  if (!termId) { alert('Please select a term.'); return }
  const teacherId = document.getElementById('u-teacher').value
  const period = document.getElementById('u-period').value.trim()
  let saved = 0
  const rows = [...document.querySelectorAll('#line-items-container .line-item-row')]
  for (const row of rows) {
    const inputs = row.querySelectorAll('input')
    const selects = row.querySelectorAll('select')
    const desc = inputs[0].value.trim()
    const type = selects[0].value
    const hours = parseFloat(inputs[1].value) || 0
    const amount = parseFloat(inputs[2].value) || 0
    if (!desc && amount === 0) continue
    const teacher = D.teachers.find(t => t.id === teacherId)
    const rate = type === 'admin' ? (teacher?.adminRatePerHour || 0) : (teacher?.ratePerHour || 0)
    await insertExpenseEntry({
      id: uid(), termId, teacherId, period, type,
      desc: desc || '(no description)', hours,
      rate: hours > 0 && amount > 0 ? Math.round(amount / hours * 100) / 100 : rate,
      amount, source: uploadedFileName,
    })
    saved++
  }
  document.getElementById('upload-step-2').style.display = 'none'
  document.getElementById('upload-step-3').style.display = 'block'
  const term = D.terms.find(t => t.id === termId)
  document.getElementById('upload-success-msg').textContent =
    `${saved} expense ${saved === 1 ? 'entry' : 'entries'} saved to ${term ? term.name + ' ' + term.year : 'selected term'} — ${teacherName(teacherId)}`
  selectedUploadTermId = ''
}

// ── MODALS ───────────────────────────────────────────────────
window.closeModal = function (id) { document.getElementById(id).classList.remove('active') }
document.querySelectorAll('.modal-overlay').forEach(m =>
  m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active') })
)

// ── INIT ─────────────────────────────────────────────────────
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const email = document.getElementById('login-email').value
  const password = document.getElementById('login-password').value
  const errEl = document.getElementById('login-error')
  try {
    errEl.textContent = ''
    await signIn(email, password)
  } catch (err) {
    errEl.textContent = err.message || 'Login failed.'
  }
})

document.getElementById('logout-btn').addEventListener('click', signOut)

initAuth(async () => {
  await loadAll()
  populateTermSelects()
  renderDashboard()
})
