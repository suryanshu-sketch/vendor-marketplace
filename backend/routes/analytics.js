const express = require('express');
const db = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

// GET /api/analytics - role-aware dashboard metrics
router.get('/analytics', authRequired, (req, res) => {
  if (req.user.role === 'farmer') {
    const products = db.get('products').filter({ farmerId: req.user.id }).value();
    const orders = db.get('orders').filter({ farmerId: req.user.id }).value();

    const totalRevenue = +orders
      .filter(o => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.total, 0)
      .toFixed(2);

    const salesByProduct = {};
    orders.forEach(o => {
      if (o.status === 'Cancelled') return;
      o.items.forEach(li => {
        salesByProduct[li.name] = (salesByProduct[li.name] || 0) + li.quantity;
      });
    });

    const statusCounts = { Pending: 0, Accepted: 0, Shipped: 0, Completed: 0, Cancelled: 0 };
    orders.forEach(o => { statusCounts[o.status] = (statusCounts[o.status] || 0) + 1; });

    res.json({
      role: 'farmer',
      activeListings: products.filter(p => !p.archived).length,
      lowStock: products.filter(p => !p.archived && p.quantity < 10).length,
      totalOrders: orders.length,
      totalRevenue,
      statusCounts,
      demandByProduct: Object.entries(salesByProduct).map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty)
    });
  } else if (req.user.role === 'vendor') {
    const orders = db.get('orders').filter({ vendorId: req.user.id }).value();
    const totalSpend = +orders
      .filter(o => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.total, 0)
      .toFixed(2);

    const spendByFarmer = {};
    const users = db.get('users').value();
    orders.forEach(o => {
      if (o.status === 'Cancelled') return;
      const name = users.find(u => u.id === o.farmerId)?.fullName || 'Unknown';
      spendByFarmer[name] = (spendByFarmer[name] || 0) + o.total;
    });

    const statusCounts = { Pending: 0, Accepted: 0, Shipped: 0, Completed: 0, Cancelled: 0 };
    orders.forEach(o => { statusCounts[o.status] = (statusCounts[o.status] || 0) + 1; });

    res.json({
      role: 'vendor',
      totalOrders: orders.length,
      totalSpend,
      statusCounts,
      spendByFarmer: Object.entries(spendByFarmer).map(([name, total]) => ({ name, total: +total.toFixed(2) })).sort((a, b) => b.total - a.total)
    });
  } else {
    res.status(400).json({ error: 'Unknown role.' });
  }
});

// GET /api/notifications
router.get('/notifications', authRequired, (req, res) => {
  const notifications = db.get('notifications')
    .filter({ userId: req.user.id })
    .value()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(notifications);
});

// PUT /api/notifications/:id/read
router.put('/notifications/:id/read', authRequired, (req, res) => {
  db.get('notifications').find({ id: req.params.id, userId: req.user.id }).assign({ read: true }).write();
  res.json({ success: true });
});

module.exports = router;
