const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { itemsOf, statusOf } = require('../dispensing');

const router = express.Router();

// Only the pharmacy that received the prescription may continue.
function ownPrescription(req, res, next) {
  const id = Number(req.params.id);
  const own = db.prepare('SELECT id FROM prescriptions WHERE id = ? AND pharmacy_id = ?').get(id, req.user.id);
  if (!own) {
    return res.status(403).json({ error: 'Access denied. This prescription is not for your pharmacy.' });
  }
  req.prescriptionId = id;
  next();
}

const view = (id) => ({ id, status: statusOf(id), items: itemsOf(id) });

router.get('/pharmacy/dispense/:id', requireAuth('pharmacist'), ownPrescription, (req, res) => {
  res.json(view(req.prescriptionId));
});

// Mark one medicine as dispensed. Each medicine can only be given once.
router.post('/pharmacy/dispense/:id/items/:itemId', requireAuth('pharmacist'), ownPrescription, (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!itemsOf(req.prescriptionId).some((i) => i.id === itemId)) {
    return res.status(404).json({ error: 'That medicine is not in this prescription.' });
  }
  const added = db
    .prepare('INSERT OR IGNORE INTO dispensed_items (item_id, pharmacist_id) VALUES (?, ?)')
    .run(itemId, req.user.id);
  if (Number(added.changes) !== 1) {
    return res.status(409).json({ error: 'This medicine was already dispensed.' });
  }
  res.json(view(req.prescriptionId));
});

module.exports = router;
