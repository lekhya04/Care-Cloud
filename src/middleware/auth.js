const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'care-cloud-dev-secret-change-me';

// One secure token that carries the user's id, name and role.
function sign(user) {
  return jwt.sign({ id: user.id, name: user.name, role: user.role }, SECRET, { expiresIn: '8h' });
}

// requireAuth()               -> any logged-in user
// requireAuth('doctor')       -> only doctors
// requireAuth('patient','doctor') -> patients and doctors
function requireAuth(...roles) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Please log in first.' });
    }
    try {
      req.user = jwt.verify(token, SECRET);
    } catch (e) {
      return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
    }
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied for your role.' });
    }
    next();
  };
}

module.exports = { SECRET, sign, requireAuth };
