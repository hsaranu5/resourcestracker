/**
 * Per key (email or IP): at most `max` requests per `windowMs`. The counters
 * live in Postgres (rate_limit_hit() in server/schema.sql) because serverless
 * instances share no memory; an in-process Map would give every instance its
 * own allowance. Stale rows are pruned by the function itself and by the
 * cron jobs (controllers/cronController.js).
 *
 * Resolves true when the caller is over the limit (and records nothing).
 */

const db = require('./database');

const rateLimited = async (key, max, windowMs) => {
  const { rows } = await db.query('SELECT rate_limit_hit(?, ?, ?) AS limited', [key, max, windowMs]);
  return rows[0].limited;
};

module.exports = rateLimited;
