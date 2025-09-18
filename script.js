// ...existing code...
/* -------------------------
   Time parsing & formatting
   ------------------------- */
function parseTimeFlexible(timeStr){
  if (timeStr == null) return NaN;
  timeStr = String(timeStr).trim().toLowerCase();
  if (!timeStr) return NaN;
  timeStr = timeStr.replace(/\./g,'').trim();

  // HH:MM (24h)
  let m = timeStr.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (m) return Number(m[1])*60 + Number(m[2]);

  // 12h formats like "10pm", "10:30pm", "10 pm"
  let ampm = null;
  let ampmMatch = timeStr.match(/\s?(am|pm)$/);
  if (ampmMatch){ ampm = ampmMatch[1]; timeStr = timeStr.slice(0, ampmMatch.index).trim(); }
  if (/^\d{1,2}$/.test(timeStr)) timeStr = timeStr + ':00';
  m = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return NaN;
  let h = Number(m[1]), mm = Number(m[2]);
  if (ampm){
    if (ampm === 'am' && h === 12) h = 0;
    else if (ampm === 'pm' && h !== 12) h = h + 12;
  }
  if (h === 24) h = 0;
  return h*60 + mm;
}
function minutesTo12(mins){
  mins = ((mins % (24*60)) + (24*60)) % (24*60);
  const h = Math.floor(mins/60), m = mins%60;
  const ampm = h>=12 ? 'PM' : 'AM';
  const hh = h%12 === 0 ? 12 : h%12;
  return String(hh).padStart(2,'0') + ':' + String(m).padStart(2,'0') + ' ' + ampm;
}
function minutesTo24(mins){
  mins = ((mins % (24*60)) + (24*60)) % (24*60);
  const h = Math.floor(mins/60), m = mins%60;
  return String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
}

/* -------------------------
   Pricing rules
   ------------------------- */
const pricing = [
  { maxHours: 1,  price: 80 },
  { maxHours: 2,  price: 120 },
  { maxHours: 3,  price: 150 },
  { maxHours: 4,  price: 170 },
  { maxHours: 5,  price: 200 },
  { maxHours: 6,  price: 230 },
  { maxHours: 8,  price: 270 },
  { maxHours: 10, price: 320 },
  { maxHours: Infinity, price: 370 }
];
const ALL_NIGHT_PRICE = 180;
const PROMO_START = 22*60 + 50; // 22:50
const PROMO_END = 5*60;         // 05:00
const MIN_PROMO_HOURS = 6;      // 6 hours

function computeCharge(startStr, endStr){
  // startStr, endStr are "HH:MM" (or any parseable)
  const s = parseTimeFlexible(startStr);
  const eRaw = parseTimeFlexible(endStr);
  if (!Number.isFinite(s) || !Number.isFinite(eRaw)) return { hours: 0, price: 0 };

  let e = eRaw;
  if (e < s) e += 24*60; // crosses midnight

  const diff = e - s; // minutes
  const rawH = Math.floor(diff/60);
  const mins = diff % 60;
  let counted = rawH;
  if (mins >= 15) counted += 1;
  else if (rawH === 0 && mins > 0) counted = 1;
  if (diff > 0 && counted < 1) counted = 1;

  // promo: entire stay between 22:50 and next-day 05:00 AND duration >= MIN_PROMO_HOURS
  const endAdj = e;
  const startM = s;
  // For promo, start must be >= 22:50 (same day) and endAdj must be <= 24*60 + 05:00
  const promoApplies = (startM >= PROMO_START) && (endAdj <= (24*60 + PROMO_END)) && (diff >= MIN_PROMO_HOURS*60);

  const price = promoApplies ? ALL_NIGHT_PRICE : pricing.find(p => counted <= p.maxHours).price;
  return { hours: promoApplies ? MIN_PROMO_HOURS : counted, price, promo: promoApplies };
}

/* -------------------------
   UI: drawer toggle & calculator
   ------------------------- */
function toggleDrawer(){
  const ov = document.getElementById('drawerOverlay');
  ov.classList.toggle('open');
  // recalc when opening
  if (ov.classList.contains('open')) calcPrice();
}
function calcPrice(){
  const ti = document.getElementById('calcIn').value;
  const to = document.getElementById('calcOut').value;
  if (!ti || !to){ document.getElementById('calcPrice').textContent = '₱0'; document.getElementById('calcHours').textContent = '0 hour(s)'; return; }
  const r = computeCharge(ti, to);
  document.getElementById('calcPrice').textContent = '₱' + r.price;
  document.getElementById('calcHours').textContent = r.hours + ' hour(s)';
}

/* -------------------------
   Helpers: set Now button
   ------------------------- */
function setNow(fieldId){
  const el = document.getElementById(fieldId);
  const d = new Date();
  const hh = String(d.getHours()).padStart(2,'0');
  const mm = String(d.getMinutes()).padStart(2,'0');
  el.value = hh + ':' + mm;
}

/* -------------------------
   Records table handling
   ------------------------- */
const tbody = document.querySelector('#records tbody');
const dailyTotalEl = document.getElementById('dailyTotal');
let recordNumber = 0;

function updateDailyTotal(){
  let sum = 0;
  tbody.querySelectorAll('tr').forEach(tr => {
    const txt = tr.querySelector('.price')?.textContent || '';
    const digits = txt.replace(/[^\d]/g,'');
    const v = Number(digits) || 0;
    sum += v;
  });
  dailyTotalEl.textContent = '₱' + sum;
}

function addRecord(name, timeInVal, timeOutVal, paymentVal, remarksVal){
  recordNumber++;
  const tr = document.createElement('tr');

  // TimeIn display: friendly 12h
  const inMins = parseTimeFlexible(timeInVal);
  const timeInDisplay = Number.isFinite(inMins) ? minutesTo12(inMins) : timeInVal;

  // create timeOut input cell (inline editor)
  const timeOutInput = document.createElement('input');
  timeOutInput.type = 'time';
  timeOutInput.value = timeOutVal || '';
  timeOutInput.step = 60;
  timeOutInput.style.padding = '6px';
  timeOutInput.style.borderRadius = '6px';
  timeOutInput.style.border = '1px solid ' + getComputedStyle(document.documentElement).getPropertyValue('--border').trim();

  const nowBtn = document.createElement('button');
  nowBtn.type = 'button';
  nowBtn.className = 'small-now';
  nowBtn.textContent = 'Now';
  nowBtn.addEventListener('click', () => {
    const d = new Date(); timeOutInput.value = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
    timeOutInput.dispatchEvent(new Event('change'));
  });

  // payment select for row
  const paySelect = document.createElement('select');
  ['','Cash','GCash'].forEach(o => {
    const opt = document.createElement('option'); opt.value = o; opt.textContent = o || '—'; paySelect.appendChild(opt);
  });
  paySelect.value = paymentVal || '';

  // remarks input
  const remarksInput = document.createElement('input');
  remarksInput.type = 'text'; remarksInput.value = remarksVal || ''; remarksInput.style.width = '95%';

  // build row HTML base cells
  tr.innerHTML = `
    <td>${recordNumber}</td>
    <td>${escapeHtml(name)}</td>
    <td>${escapeHtml(timeInDisplay)}</td>
    <td></td>
    <td class="hours"></td>
    <td class="price"></td>
    <td></td>
    <td></td>
  `;

  // insert interactive elements into proper cells
  const cellTimeOut = tr.children[3];
  const wrap = document.createElement('div'); wrap.className = 'time-cell';
  wrap.appendChild(timeOutInput); wrap.appendChild(nowBtn);
  cellTimeOut.appendChild(wrap);

  const cellHours = tr.querySelector('.hours');
  const cellPrice = tr.querySelector('.price');
  const cellPay = tr.children[6];
  const cellRemarks = tr.children[7];
  cellPay.appendChild(paySelect);
  cellRemarks.appendChild(remarksInput);

  // store normalized timeIn on dataset for use in calculations
  if (Number.isFinite(inMins)) {
    tr.dataset.timeIn = minutesTo24(inMins); // normalized HH:MM
  } else {
    tr.dataset.timeIn = timeInVal;
  }

  // event: when timeOut changes -> recalculate
  timeOutInput.addEventListener('change', () => {
    // normalize displayed timeOut to HH:MM
    const raw = timeOutInput.value;
    const parsed = parseTimeFlexible(raw);
    if (!Number.isFinite(parsed)) {
      // invalid — keep raw
      timeOutInput.value = raw;
      cellHours.textContent = '';
      cellPrice.textContent = '';
      updateDailyTotal();
      return;
    }
    timeOutInput.value = minutesTo24(parsed);
    tr.dataset.timeOut = timeOutInput.value;
    recalcRow(tr);
  });

  // initial calculation if timeOut given
  if (timeOutVal) {
    const parsed = parseTimeFlexible(timeOutVal);
    if (Number.isFinite(parsed)) {
      timeOutInput.value = minutesTo24(parsed);
      tr.dataset.timeOut = timeOutInput.value;
    } else {
      tr.dataset.timeOut = timeOutVal;
    }
    recalcRow(tr);
  }

  tbody.appendChild(tr);
  updateDailyTotal();
}

/* recalc a row (hours & price) */
function recalcRow(tr){
  const tin = tr.dataset.timeIn;
  const tout = tr.dataset.timeOut;
  if (!tin || !tout) {
    tr.querySelector('.hours').textContent = tout ? '' : '—';
    tr.querySelector('.price').textContent = tout ? '' : '—';
    updateDailyTotal();
    return;
  }
  const res = computeCharge(tin, tout);
  tr.querySelector('.hours').textContent = res.promo ? `Promo (≥${MIN_PROMO_HOURS}h)` : res.hours;
  tr.querySelector('.price').textContent = '₱' + res.price;
  updateDailyTotal();
}

/* escape helper */
function escapeHtml(s){
  return String(s||'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
}

/* Add record via form */
document.getElementById('addForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('name').value.trim();
  const tInRaw = document.getElementById('timeIn').value;
  const tOutRaw = document.getElementById('timeOut').value;
  const payment = document.getElementById('payment').value;
  const remarks = document.getElementById('remarks').value;
  if (!name || !tInRaw){
    alert('Name and Time In are required.');
    return;
  }
  // we use the time input values (HH:MM). Users can still type into inputs if browser supports.
  addRecord(name, tInRaw, tOutRaw || '', payment, remarks);
  e.target.reset();
});

/* set Now buttons in form */
document.querySelectorAll('.now-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.previousElementSibling;
    const d = new Date();
    target.value = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
  });
});

/* recalc row helper triggered on external row changes if needed */
function updateAllRows(){
  tbody.querySelectorAll('tr').forEach(tr => recalcRow(tr));
}

/* helper to trigger now button inside row */
function setNowDirect(btn){
  const input = btn.previousElementSibling;
  const d = new Date();
  input.value = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
  input.dispatchEvent(new Event('change'));
}

/* expose setNowDirect globally so inline onclick works if used */
window.setNowDirect = setNowDirect;
window.toggleDrawer = toggleDrawer;

/* initial: recalc totals if any rows present */
updateDailyTotal();
// ...existing code...