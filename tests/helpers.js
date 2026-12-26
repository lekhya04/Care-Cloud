// Small helpers shared by the tests (set process.env.DB_PATH before requiring this file).
const bcrypt = require('bcryptjs');
const db = require('../src/db');
const { sign } = require('../src/middleware/auth');

function makeUser({ name, email, role = 'patient', password = 'Strong@123', speciality = null, pharmacy = null }) {
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role, speciality, pharmacy_name) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, email, bcrypt.hashSync(password, 4), role, speciality, pharmacy);
  const user = { id: Number(info.lastInsertRowid), name, email, role, password };
  user.token = sign(user);
  return user;
}

const auth = (user) => ({ Authorization: `Bearer ${user.token}` });

module.exports = { db, makeUser, auth };
