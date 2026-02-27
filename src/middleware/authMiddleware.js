import jwt from 'jsonwebtoken';

export const authenticateToken = (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token      = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'Access token required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = {
      id:    decoded.userId,
      email: decoded.email,
      name:  decoded.name,
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExiredError'){
      return res.status(401).json({ error: 'Token expired' });
    }
    return res.status(401).json({ error: 'invalid' });
  }
};