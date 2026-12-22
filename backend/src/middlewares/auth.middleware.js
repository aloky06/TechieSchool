const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const authorization = req.get('authorization');
  const token = authorization && authorization.match(/^Bearer\s+(.+)$/i);

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required.' });
  }

  try {
    req.user = jwt.verify(token[1], process.env.JWT_SECRET);
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Authentication token is invalid or expired.' });
    }
    return next(error);
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to access this resource.' });
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
