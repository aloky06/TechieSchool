function validateJsonBody(req, res, next) {
  if (!req.is('application/json')) {
    return res.status(415).json({ error: 'Request must use the application/json content type.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Request body must be a JSON object.' });
  }
  return next();
}

module.exports = validateJsonBody;
