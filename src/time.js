// Small date and time helpers. Dates look like 2026-12-25, times like 09:30 (server local time).
const pad = (n) => String(n).padStart(2, '0');

function isoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
function fromMinutes(n) {
  return `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
}
function at(date, hhmm) {
  return new Date(`${date}T${hhmm}:00`);
}
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

// "Now" can be replaced in tests with  app.locals.now = () => new Date(...)
function getNow(req) {
  return req.app && req.app.locals && req.app.locals.now ? req.app.locals.now() : new Date();
}

module.exports = { isoDate, toMinutes, fromMinutes, at, isDate, isTime, getNow };
