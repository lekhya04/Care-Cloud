// Adds demo accounts so you can try every role.  Run:  npm run seed
// Password for every demo account: Care@1234
const bcrypt = require('bcryptjs');
const db = require('./db');

const password = 'Care@1234';
const hash = bcrypt.hashSync(password, 10);

const users = [
  ['Care Admin', 'admin@carecloud.test', 'admin', null, null],
  ['Dr. Meera Rao', 'meera@carecloud.test', 'doctor', 'General Physician', null],
  ['Dr. Arjun Nair', 'arjun@carecloud.test', 'doctor', 'Cardiologist', null],
  ['Dr. Sana Iqbal', 'sana@carecloud.test', 'doctor', 'Paediatrician', null],
  ['Ravi Kumar', 'ravi@carecloud.test', 'pharmacist', null, 'MediCare Pharmacy'],
  ['Anita Sharma', 'anita@carecloud.test', 'pharmacist', null, 'HealthPlus Pharmacy'],
  ['Asha Rao', 'asha@carecloud.test', 'patient', null, null],
];

const insert = db.prepare(
  'INSERT OR IGNORE INTO users (name, email, password_hash, role, speciality, pharmacy_name) VALUES (?, ?, ?, ?, ?, ?)'
);
let added = 0;
for (const [name, email, role, speciality, pharmacy] of users) {
  added += Number(insert.run(name, email, hash, role, speciality, pharmacy).changes);
}
console.log(`Demo accounts added: ${added}. Password for all: ${password}`);
