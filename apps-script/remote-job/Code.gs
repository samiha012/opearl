/**
 * OPearl remote job application backend (Google Apps Script web app).
 *
 * Receives the JSON that remote-job.html POSTs, validates it and appends one
 * row to the "Remote Job Applications" tab of the Google Sheet this script is
 * bound to (a separate sheet from job applications and seminar registrations).
 *
 * Response contract (what remote-job.html expects):
 *   success -> { ok: true,  refId: "RJ-251111-7K3Q" }
 *   failure -> { ok: false, code: "PHONE" | "DUPLICATE" | ... }
 *
 * Setup: see apps-script/remote-job/README.md.
 */

const SHEET_NAME = 'Remote Job Applications';

// Must match the options in remote-job.html
const IPHONE_MODELS = ['iPhone 12', 'iPhone 13', 'iPhone 14', 'iPhone 15', 'iPhone 16', 'iPhone 17', 'iPhone 18'];
const HOURS_MIN = 2;
const HOURS_MAX = 75;
const HSC_YEAR_MIN = 1970;

// [header, field in the submitted JSON (or a computed key)]
const COLUMNS = [
  ['Submitted At', '_submittedAt'],
  ['Reference ID', '_refId'],
  ['Status', '_status'],
  ['Name', 'fullName'],
  ['Phone', 'phone'],
  ['HSC Year', 'hscYear'],
  ['Latest Institution', 'institution'],
  ['Grade', 'grade'],
  ['iPhone Model', 'iphoneModel'],
  ['Weekly Hours', 'weeklyHours'],
  ['Address', 'address'],
  ['Form Language', 'lang'],
];

/* ------------------------------------------------------------------ */
/* Run once from the editor: creates the tab and its headers.          */
/* ------------------------------------------------------------------ */
function setup() {
  const sheet = getSheet_();
  Logger.log('Sheet tab ready: ' + sheet.getName());
}

/* ------------------------------------------------------------------ */
/* Web app entry points                                               */
/* ------------------------------------------------------------------ */
function doGet() {
  return json_({ ok: true, service: 'opearl-remote-job' });
}

function doPost(e) {
  let data;
  try {
    data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return fail_('SERVER');
  }

  // Honeypot: real users never fill the hidden "website" field.
  // Pretend success so bots don't retry.
  if (str_(data.website)) return json_({ ok: true, refId: makeRefId_() });

  const invalid = validate_(data);
  if (invalid) return fail_(invalid);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return fail_('BUSY');

  try {
    const sheet = getSheet_();
    if (isDuplicate_(sheet, data.phone)) return fail_('DUPLICATE');

    const refId = makeRefId_();
    const computed = {
      _submittedAt: Utilities.formatDate(new Date(), 'Asia/Dhaka', 'yyyy-MM-dd HH:mm:ss'),
      _refId: refId,
      _status: 'New',
    };

    const row = COLUMNS.map(([, key]) =>
      safeCell_(key in computed ? computed[key] : str_(data[key])),
    );
    sheet.appendRow(row);

    return json_({ ok: true, refId: refId });
  } catch (err) {
    console.error(err);
    return fail_('SERVER');
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* Validation (mirrors the checks in remote-job.html)                 */
/* ------------------------------------------------------------------ */
function validate_(d) {
  if (str_(d.fullName).length < 2) return 'NAME';

  d.phone = normalizeBdPhone_(d.phone);
  if (!d.phone) return 'PHONE';

  const year = Number(str_(d.hscYear));
  if (!Number.isInteger(year) || year < HSC_YEAR_MIN || year > new Date().getFullYear() + 1) return 'YEAR';
  d.hscYear = String(year);

  if (!str_(d.institution) || !str_(d.grade)) return 'EDU';

  if (IPHONE_MODELS.indexOf(str_(d.iphoneModel)) === -1) return 'IPHONE';

  const hours = Number(str_(d.weeklyHours));
  if (!Number.isInteger(hours) || hours < HOURS_MIN || hours > HOURS_MAX) return 'HOURS';
  d.weeklyHours = String(hours);

  if (str_(d.address).length < 3) return 'ADDRESS';
  if (str_(d.consent) !== 'yes') return 'CONSENT';
  return null;
}

function normalizeBdPhone_(p) {
  let digits = str_(p).replace(/\D/g, '');
  if (digits.indexOf('880') === 0) digits = '0' + digits.slice(3);
  if (digits.length === 10 && digits.charAt(0) === '1') digits = '0' + digits;
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}

// One application per phone number
function isDuplicate_(sheet, phone) {
  const last = sheet.getLastRow();
  if (last < 2) return false;
  const phoneCol = colIndex_('phone');
  const values = sheet.getRange(2, 1, last - 1, COLUMNS.length).getValues();
  return values.some(r => String(r[phoneCol]).replace(/^'/, '') === phone);
}

/* ------------------------------------------------------------------ */
/* Sheet helpers                                                      */
/* ------------------------------------------------------------------ */
function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('This script must be opened from the Google Sheet (Extensions > Apps Script).');
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    const headers = COLUMNS.map(c => c[0]);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    // Plain text everywhere so phone numbers keep their leading 0.
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat('@');
  } else if (sheet.getLastColumn() < COLUMNS.length) {
    // An older sheet: add headers for columns added since it was created.
    const from = sheet.getLastColumn() + 1;
    const extra = COLUMNS.slice(from - 1).map(c => c[0]);
    sheet.getRange(1, from, 1, extra.length).setValues([extra]).setFontWeight('bold');
    sheet.getRange(1, from, sheet.getMaxRows(), extra.length).setNumberFormat('@');
  }
  return sheet;
}

function colIndex_(key) {
  return COLUMNS.findIndex(c => c[1] === key);
}

/* ------------------------------------------------------------------ */
/* Small utilities                                                    */
/* ------------------------------------------------------------------ */
function makeRefId_() {
  const date = Utilities.formatDate(new Date(), 'Asia/Dhaka', 'yyMMdd');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tail = '';
  for (let i = 0; i < 4; i++) tail += chars.charAt(Math.floor(Math.random() * chars.length));
  return 'RJ-' + date + '-' + tail;
}

function str_(v) {
  return v === undefined || v === null ? '' : String(v).trim().slice(0, 2000);
}

// Stop applicant input from being run as a spreadsheet formula,
// and keep leading zeros on numbers such as phone numbers.
function safeCell_(v) {
  return /^[=+\-@]/.test(v) || /^0\d/.test(v) ? "'" + v : v;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code) {
  return json_({ ok: false, code: code });
}
