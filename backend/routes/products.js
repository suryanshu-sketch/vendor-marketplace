const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { authRequired, roleRequired } = require('../middleware/auth');

const router = express.Router();

// GET /api/products - browse/search (public to logged-in users)
router.get('/', authRequired, (req, res) => {
  const { q, location, minPrice, maxPrice, sort } = req.query;
  let products = db.get('products').filter({ archived: false }).value();

  if (q) {
    const term = q.toLowerCase();
    products = products.filter(p => p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term));
  }
  if (location) {
    const term = location.toLowerCase();
    products = products.filter(p => (p.location || '').toLowerCase().includes(term));
  }
  if (minPrice) products = products.filter(p => p.price >= parseFloat(minPrice));
  if (maxPrice) products = products.filter(p => p.price <= parseFloat(maxPrice));

  if (sort === 'price_asc') products.sort((a, b) => a.price - b.price);
  if (sort === 'price_desc') products.sort((a, b) => b.price - a.price);
  if (sort === 'newest') products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // attach farmer display info
  const users = db.get('users').value();
  products = products.map(p => {
    const farmer = users.find(u => u.id === p.farmerId);
    return { ...p, farmerName: farmer ? farmer.fullName : 'Unknown', farmerRating: farmer ? farmer.rating : null };
  });

  res.json(products);
});

// GET /api/products/mine - farmer's own listings
router.get('/mine', authRequired, roleRequired('farmer'), (req, res) => {
  const products = db.get('products').filter({ farmerId: req.user.id }).value();
  res.json(products);
});

// POST /api/products - farmer creates a listing
router.post('/', authRequired, roleRequired('farmer'), (req, res) => {
  const { name, category, price, unit, quantity, location, imageEmoji } = req.body;
  if (!name || !price || !quantity) {
    return res.status(400).json({ error: 'Name, price, and quantity are required.' });
  }

  const product = {
    id: uuidv4(),
    farmerId: req.user.id,
    name,
    category: category || 'General',
    price: parseFloat(price),
    unit: unit || 'kg',
    quantity: parseInt(quantity, 10),
    location: location || '',
    imageEmoji: imageEmoji || '🌾',
    archived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.get('products').push(product).write();
  res.status(201).json(product);
});

// PUT /api/products/:id - farmer updates price/stock
router.put('/:id', authRequired, roleRequired('farmer'), (req, res) => {
  const product = db.get('products').find({ id: req.params.id }).value();
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  if (product.farmerId !== req.user.id) return res.status(403).json({ error: 'You can only edit your own listings.' });

  const { name, category, price, unit, quantity, location, imageEmoji, archived } = req.body;
  const updates = { updatedAt: new Date().toISOString() };
  if (name !== undefined) updates.name = name;
  if (category !== undefined) updates.category = category;
  if (price !== undefined) updates.price = parseFloat(price);
  if (unit !== undefined) updates.unit = unit;
  if (quantity !== undefined) updates.quantity = parseInt(quantity, 10);
  if (location !== undefined) updates.location = location;
  if (imageEmoji !== undefined) updates.imageEmoji = imageEmoji;
  if (archived !== undefined) updates.archived = archived;

  db.get('products').find({ id: req.params.id }).assign(updates).write();
  res.json(db.get('products').find({ id: req.params.id }).value());
});

// DELETE /api/products/:id
router.delete('/:id', authRequired, roleRequired('farmer'), (req, res) => {
  const product = db.get('products').find({ id: req.params.id }).value();
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  if (product.farmerId !== req.user.id) return res.status(403).json({ error: 'You can only remove your own listings.' });

  db.get('products').remove({ id: req.params.id }).write();
  res.json({ success: true });
});

module.exports = router;
