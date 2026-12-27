const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');
const { Pool } = require('pg');
const { z } = require('zod');
const crypto = require('node:crypto');

const app = express();
const port = Number(process.env.PORT || 10000);
const publicWebUrl = process.env.PUBLIC_WEB_URL || 'https://wassal-sa.onrender.com';
const allowedOrigins = (process.env.CORS_ORIGINS || publicWebUrl).split(',').map(v => v.trim()).filter(Boolean);
const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
}) : null;

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin(origin, callback) {
  if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error('Origin not allowed'));
}}));
app.use(express.json({ limit: '20kb' }));
app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: 'draft-8', legacyHeaders: false }));

const serviceMap = {
  'طلب من متجر': 'store_order',
  'توصيل غرض': 'parcel_delivery',
  'طلب خاص': 'special_request',
  'حلول للمتاجر': 'merchant_solution'
};
const orderSchema = z.object({
  service: z.enum(['طلب من متجر', 'توصيل غرض', 'طلب خاص', 'حلول للمتاجر']),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^(?:\+?966|0)?5[0-9٠-٩]{8}$/),
  city: z.enum(['مكة المكرمة', 'جدة']),
  details: z.string().trim().min(4).max(1000)
});

function requireDatabase(req, res, next) {
  if (!pool) return res.status(503).json({ error: 'database_not_configured', message: 'الخدمة قيد التجهيز ولم يتم تفعيل استقبال الطلبات بعد.' });
  next();
}
function signAdminToken(username) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: username, role: 'admin', exp: Math.floor(Date.now()/1000) + 8*60*60 })).toString('base64url');
  const body = header + '.' + payload;
  const signature = crypto.createHmac('sha256', process.env.JWT_SECRET).update(body).digest('base64url');
  return body + '.' + signature;
}
function requireAdmin(req, res, next) {
  const supplied = req.get('authorization') || '';
  const token = supplied.startsWith('Bearer ') ? supplied.slice(7) : '';
  let valid = false;
  if (process.env.ADMIN_API_TOKEN) {
    const a = crypto.createHash('sha256').update(token).digest();
    const b = crypto.createHash('sha256').update(process.env.ADMIN_API_TOKEN).digest();
    valid = crypto.timingSafeEqual(a, b);
  }
  if (!valid && process.env.JWT_SECRET && token.split('.').length === 3) {
    try {
      const [header, payload, signature] = token.split('.');
      const body = header + '.' + payload;
      const expected = crypto.createHmac('sha256', process.env.JWT_SECRET).update(body).digest();
      const actual = Buffer.from(signature, 'base64url');
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      valid = actual.length === expected.length && crypto.timingSafeEqual(actual, expected) && data.role === 'admin' && data.sub === process.env.ADMIN_USERNAME && data.exp > Math.floor(Date.now()/1000);
    } catch { valid = false; }
  }
  if (!valid) return res.status(401).json({ error: 'unauthorized' });
  next();
}
function moyasarAuth() {
  const key = process.env.MOYASAR_SECRET_KEY;
  if (!key) throw new Error('Moyasar secret key is not configured');
  return 'Basic ' + Buffer.from(key + ':').toString('base64');
}

app.get('/healthz', async (req, res) => {
  let database = 'not_configured';
  if (pool) {
    try { await pool.query('SELECT 1'); database = 'connected'; }
    catch { database = 'unavailable'; }
  }
  res.status(200).json({ service: 'wassal-api', status: database === 'connected' ? 'ready' : 'setup_required', database, timestamp: new Date().toISOString() });
});


const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false });
app.post('/api/admin/login', loginLimiter, (req, res) => {
  const schema = z.object({ username: z.string().min(1).max(80), password: z.string().min(1).max(200) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.JWT_SECRET) {
    return res.status(503).json({ error: 'admin_auth_not_configured' });
  }
  const userHash = crypto.createHash('sha256').update(parsed.data.username).digest();
  const expectedUserHash = crypto.createHash('sha256').update(process.env.ADMIN_USERNAME).digest();
  const passHash = crypto.createHash('sha256').update(parsed.data.password).digest();
  const expectedPassHash = crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest();
  if (!crypto.timingSafeEqual(userHash, expectedUserHash) || !crypto.timingSafeEqual(passHash, expectedPassHash)) {
    return res.status(401).json({ error: 'invalid_credentials' });
  }
  res.json({ token: signAdminToken(parsed.data.username), expires_in: 28800 });
});

app.get('/api/admin/orders', requireDatabase, requireAdmin, async (req, res, next) => {
  try {
    const rows = await pool.query(
      'SELECT id, service_type, customer_name, customer_phone, city, details, status, quoted_amount_halalas, payment_status, created_at FROM orders ORDER BY created_at DESC LIMIT 100'
    );
    res.json({ orders: rows.rows });
  } catch (error) { next(error); }
});

app.post('/api/orders', requireDatabase, async (req, res, next) => {
  try {
    const parsed = orderSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'invalid_order', details: parsed.error.issues.map(i => ({ field: i.path.join('.'), message: i.message })) });
    if (parsed.data.city === 'جدة') return res.status(409).json({ error: 'city_not_open', message: 'الخدمة في جدة ستتاح بعد إطلاق مكة المكرمة.' });
    const d = parsed.data;
    const result = await pool.query(
      'INSERT INTO orders (service_type, customer_name, customer_phone, city, details) VALUES ($1,$2,$3,$4,$5) RETURNING id, status, created_at',
      [serviceMap[d.service], d.name, d.phone, d.city, d.details]
    );
    res.status(201).json({ order: result.rows[0], message: 'تم استلام طلبك المبدئي وسيتم مراجعته لتحديد السعر.' });
  } catch (error) { next(error); }
});

app.post('/api/admin/orders/:id/quote', requireDatabase, requireAdmin, async (req, res, next) => {
  try {
    const idSchema = z.string().uuid();
    const amountSchema = z.object({ amount_halalas: z.number().int().min(100).max(10000000) });
    if (!idSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'invalid_order_id' });
    const parsed = amountSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'invalid_quote' });
    const authorization = moyasarAuth();
    const result = await pool.query(
      "UPDATE orders SET quoted_amount_halalas=$1, status='awaiting_payment', updated_at=NOW() WHERE id=$2 AND payment_status='unpaid' RETURNING id, quoted_amount_halalas, currency",
      [parsed.data.amount_halalas, req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'order_not_found_or_already_paid' });
    const order = result.rows[0];
    const checkoutResponse = await fetch('https://api.moyasar.com/v1/checkouts', {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        amount: order.quoted_amount_halalas,
        currency: 'SAR',
        description: 'WASSAL order ' + order.id,
        success_url: publicWebUrl + '/payment-result.html?order_id=' + order.id,
        back_url: publicWebUrl + '/',
        metadata: { order_id: order.id, platform: 'wassal' }
      })
    });
    const checkout = await checkoutResponse.json();
    if (!checkoutResponse.ok || !checkout.url || !checkout.id) {
      return res.status(502).json({ error: 'payment_provider_error', message: 'تعذر إنشاء رابط الدفع. لم يتم تحصيل أي مبلغ.' });
    }
    await pool.query(
      "INSERT INTO payments (order_id, checkout_id, amount_halalas, status) VALUES ($1,$2,$3,'pending')",
      [order.id, checkout.id, order.quoted_amount_halalas]
    );
    res.json({ order_id: order.id, amount_halalas: order.quoted_amount_halalas, currency: 'SAR', payment_url: checkout.url, checkout_id: checkout.id });
  } catch (error) { next(error); }
});

app.get('/api/payments/confirm', requireDatabase, async (req, res, next) => {
  try {
    const checkoutId = z.string().uuid().safeParse(req.query.checkout_id);
    if (!checkoutId.success) return res.status(400).json({ error: 'invalid_checkout_id' });
    const local = await pool.query('SELECT p.id, p.order_id, p.amount_halalas, p.status, o.payment_status FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.checkout_id=$1', [checkoutId.data]);
    if (!local.rowCount) return res.status(404).json({ error: 'checkout_not_found' });
    if (local.rows[0].status === 'paid') return res.json({ status: 'paid', order_id: local.rows[0].order_id });
    const response = await fetch('https://api.moyasar.com/v1/checkouts/' + encodeURIComponent(checkoutId.data), {
      headers: { Authorization: moyasarAuth(), Accept: 'application/json' }
    });
    const checkout = await response.json();
    if (!response.ok) return res.status(502).json({ error: 'payment_verification_failed' });
    const row = local.rows[0];
    if (checkout.status !== 'completed' || checkout.amount !== row.amount_halalas || checkout.currency !== 'SAR' || checkout.metadata?.order_id !== row.order_id || !checkout.payment_id) {
      return res.status(409).json({ status: 'not_paid', message: 'لم يتم تأكيد الدفع بعد.' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("UPDATE payments SET status='paid', gateway_payment_id=$1, updated_at=NOW() WHERE checkout_id=$2", [checkout.payment_id, checkoutId.data]);
      await client.query("UPDATE orders SET payment_status='paid', status='paid_awaiting_assignment', updated_at=NOW() WHERE id=$1", [row.order_id]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
    res.json({ status: 'paid', order_id: row.order_id, payment_id: checkout.payment_id });
  } catch (error) { next(error); }
});


app.post('/api/payments/moyasar-webhook', requireDatabase, async (req, res, next) => {
  try {
    const expected = process.env.MOYASAR_WEBHOOK_SECRET || '';
    const supplied = typeof req.body?.secret_token === 'string' ? req.body.secret_token : '';
    const expectedDigest = crypto.createHash('sha256').update(expected || 'missing').digest();
    const suppliedDigest = crypto.createHash('sha256').update(supplied).digest();
    if (!expected || !crypto.timingSafeEqual(expectedDigest, suppliedDigest)) {
      return res.status(401).json({ error: 'invalid_webhook_secret' });
    }
    const event = req.body;
    if (event.type === 'webhook_verification') {
      console.log('Moyasar webhook verification event received; verify the code in the merchant dashboard.');
      return res.status(200).json({ received: true, verification_required: true });
    }
    const payment = event.data || {};
    const orderId = payment.metadata?.order_id;
    if (!['payment_paid', 'payment_refunded', 'payment_failed', 'payment_voided'].includes(event.type) || !orderId) {
      return res.status(200).json({ received: true, ignored: true });
    }
    const match = await pool.query(
      'SELECT id, order_id, amount_halalas FROM payments WHERE order_id=$1 AND amount_halalas=$2 ORDER BY created_at DESC LIMIT 1',
      [orderId, payment.amount]
    );
    if (!match.rowCount || payment.currency !== 'SAR') return res.status(200).json({ received: true, unmatched: true });
    const row = match.rows[0];
    if (event.type === 'payment_paid' && payment.status === 'paid') {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("UPDATE payments SET status='paid', gateway_payment_id=$1, updated_at=NOW() WHERE id=$2", [payment.id, row.id]);
        await client.query("UPDATE orders SET payment_status='paid', status='paid_awaiting_assignment', updated_at=NOW() WHERE id=$1", [row.order_id]);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    } else if (event.type === 'payment_refunded') {
      await pool.query("UPDATE payments SET status='refunded', gateway_payment_id=$1, updated_at=NOW() WHERE id=$2", [payment.id, row.id]);
      await pool.query("UPDATE orders SET payment_status='refunded', status='refund_review', updated_at=NOW() WHERE id=$1", [row.order_id]);
    } else if (event.type === 'payment_failed' || event.type === 'payment_voided') {
      await pool.query("UPDATE payments SET status=$1, gateway_payment_id=$2, updated_at=NOW() WHERE id=$3 AND status<>'paid'", [event.type === 'payment_failed' ? 'failed' : 'voided', payment.id, row.id]);
    }
    res.status(200).json({ received: true });
  } catch (error) { next(error); }
});

app.use((error, req, res, next) => {
  console.error('API error:', error.message);
  res.status(500).json({ error: 'internal_error', message: 'حدث خطأ غير متوقع.' });
});
app.listen(port, '0.0.0.0', () => console.log('WASSAL API listening on ' + port));
