const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

// POST /api/orders - vendor places an order (cart checkout)
// body: { items: [{ productId, quantity }] }
router.post('/', authRequired, roleRequired('vendor'), (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order must include at least one item.' });
  }

  const products = db.get('products');
  const createdOrders = [];
  const errors = [];

  // Group items by farmer so each farmer gets their own order
  const byFarmer = {};

  for (const item of items) {
    const product = products.find({ id: item.productId }).value();
    if (!product) { errors.push(`Product ${item.productId} not found.`); continue; }
    if (product.quantity < item.quantity) {
      errors.push(`Only ${product.quantity} ${product.unit} of ${product.name} available.`);
      continue;
    }
    if (!byFarmer[product.farmerId]) byFarmer[product.farmerId] = [];
    byFarmer[product.farmerId].push({ product, quantity: item.quantity });
  }

  if (errors.length > 0) {
    return res.status(400).json({ error: errors.join(' ') });
  }

  for (const farmerId of Object.keys(byFarmer)) {
    const lineItems = byFarmer[farmerId].map(li => ({
      productId: li.product.id,
      name: li.product.name,
      price: li.product.price,
      unit: li.product.unit,
      quantity: li.quantity,
      subtotal: +(li.product.price * li.quantity).toFixed(2)
    }));
    const total = +lineItems.reduce((sum, li) => sum + li.subtotal, 0).toFixed(2);

    const order = {
      id: uuidv4(),
      vendorId: req.user.id,
      farmerId,
      items: lineItems,
      total,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    db.get('orders').push(order).write();
    createdOrders.push(order);

    // decrement stock
    for (const li of byFarmer[farmerId]) {
      db.get('products').find({ id: li.product.id }).assign({ quantity: li.product.quantity - li.quantity }).write();
    }

    // notification for farmer
    db.get('notifications').push({
      id: uuidv4(),
      userId: farmerId,
      message: `New order received from ${req.user.fullName} (${lineItems.length} item${lineItems.length > 1 ? 's' : ''}, ₹${total})`,
      read: false,
      createdAt: new Date().toISOString()
    }).write();
  }

  res.status(201).json({ orders: createdOrders });
});

// GET /api/orders - list orders for current user (role-aware)
router.get('/', authRequired, (req, res) => {
  const key = req.user.role === 'farmer' ? 'farmerId' : 'vendorId';
  let orders = db.get('orders').filter({ [key]: req.user.id }).value();
  orders = [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const users = db.get('users').value();
  orders = orders.map(o => ({
    ...o,
    farmerName: users.find(u => u.id === o.farmerId)?.fullName || 'Unknown',
    vendorName: users.find(u => u.id === o.vendorId)?.fullName || 'Unknown'
  }));

  res.json(orders);
});

// PUT /api/orders/:id/status - farmer updates order status
router.put('/:id/status', authRequired, roleRequired('farmer'), (req, res) => {
  const order = db.get('orders').find({ id: req.params.id }).value();
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.farmerId !== req.user.id) return res.status(403).json({ error: 'You can only update your own orders.' });

  const { status } = req.body;
  const valid = ['Pending', 'Accepted', 'Shipped', 'Completed', 'Cancelled'];
  if (!valid.includes(status)) return res.status(400).json({ error: `Status must be one of: ${valid.join(', ')}` });

  db.get('orders').find({ id: req.params.id }).assign({ status, updatedAt: new Date().toISOString() }).write();

  db.get('notifications').push({
    id: uuidv4(),
    userId: order.vendorId,
    message: `Your order is now "${status}"`,
    read: false,
    createdAt: new Date().toISOString()
  }).write();

  res.json(db.get('orders').find({ id: req.params.id }).value());
});

module.exports = router;
