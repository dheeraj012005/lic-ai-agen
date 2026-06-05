export function adminAuth(req, res, next) {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured) return next();

  const header = req.headers.authorization || '';
  const token = header.replace('Bearer ', '').trim();
  if (token === configured) return next();

  return res.status(401).json({ error: 'Unauthorized. Add Authorization: Bearer ADMIN_PASSWORD' });
}
