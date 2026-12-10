// Finds the logged-in user from the session cookie.
const db = require('./db');
const { parseCookies, readSession, COOKIE } = require('./security');
const { HttpError } = require('./router');

async function getUser(req) {
  const id = readSession(parseCookies(req.headers.cookie)[COOKIE]);
  if (!id) return null;
  const u = await db.users.findOne({ _id: id });
  return u && !u.disabled ? u : null;
}
// roles: undefined = any signed-in team member; 'admin' = admins only
async function requireUser(req, role) {
  const u = await getUser(req);
  if (!u) throw new HttpError(401, 'Please sign in.');
  if (role === 'admin' && u.role !== 'admin') throw new HttpError(403, 'Only admins can do that.');
  return u;
}
module.exports = { getUser, requireUser };
