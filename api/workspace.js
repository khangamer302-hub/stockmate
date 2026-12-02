import { randomUUID } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import pg from 'pg';
import { operation } from '../server/validation.js';

let pool;
function fail(message, status = 409) {
  throw Object.assign(new Error(message), { status });
}

async function identity(req) {
  const app = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) });
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) fail('Sign in to continue.', 401);
  try {
    return await getAuth(app).verifyIdToken(token, true);
  } catch {
    fail('Your session expired. Sign in again.', 401);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).end();
  if (!process.env.DATABASE_URL || !process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return res.status(503).json({ error: 'Live workspaces are awaiting Firebase and PostgreSQL configuration.' });
  }
  let client;
  try {
    const { uid } = await identity(req);
    const body = req.method === 'POST' ? operation.safeParse(req.body) : null;
    if (body && !body.success) fail('Check the supplied fields and try again.', 400);
    pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query("SELECT set_config('stockmate.uid',$1,true)", [uid]);
    if (body?.data.type === 'setup') {
      await client.query('INSERT INTO stores(owner_uid,name) VALUES($1,$2) ON CONFLICT(owner_uid) DO NOTHING', [uid, body.data.name]);
    }
    const { rows: [store] } = await client.query('SELECT tenant_id,name,timezone FROM stores WHERE owner_uid=$1', [uid]);
    if (!store) {
      if (body) fail('Create your workspace first.', 403);
      await client.query('COMMIT');
      return res.json({ store: null });
    }
    const tenant = store.tenant_id;
    await client.query("SELECT set_config('stockmate.tenant',$1,true)", [tenant]);
    const db = async (sql, ...args) => (await client.query(sql, [tenant, ...args])).rows;
    const change = body?.data;
    if (change && change.type !== 'setup') await mutate(db, change);
    const products = await db('SELECT * FROM products WHERE tenant_id=$1 ORDER BY name');
    const orders = await db(`SELECT o.*, to_char(o.created_at AT TIME ZONE s.timezone,'YYYY-MM-DD') AS local_date,
        COALESCE(json_agg(json_build_object('id',i.product_id,'name',i.name,'sku',i.sku,'quantity',i.quantity,'price',i.price,'cost',i.cost) ORDER BY i.name) FILTER (WHERE i.product_id IS NOT NULL),'[]') AS items
      FROM orders o JOIN stores s USING(tenant_id) LEFT JOIN order_items i ON i.tenant_id=o.tenant_id AND i.order_id=o.id
      WHERE o.tenant_id=$1 GROUP BY o.tenant_id,o.id,s.timezone ORDER BY o.created_at DESC`);
    const logs = await db('SELECT l.*,p.name FROM stock_logs l JOIN products p USING(tenant_id) WHERE l.tenant_id=$1 AND l.product_id=p.id ORDER BY l.created_at DESC LIMIT 100');
    await client.query('COMMIT');
    return res.json({ store, products, orders, logs });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (!error.status && error.code !== '23505') console.error('Workspace request failed', error.code ?? error.name);
    const status = error.status ?? (error.code === '23505' ? 409 : 500);
    return res.status(status).json({ error: error.status ? error.message : status === 409 ? 'That SKU is already in use.' : 'Could not complete the request. Try again.' });
  } finally {
    client?.release();
  }
}

async function mutate(db, change) {
  const { id } = change;
  const log = (product, delta, reason, order = null) => db(
    'INSERT INTO stock_logs(tenant_id,product_id,delta,reason,order_id) VALUES($1,$2,$3,$4,$5)', product, delta, reason, order);
  switch (change.type) {
    case 'product': {
      const { name, cost, price, threshold, stock } = change;
      const sku = change.sku.toUpperCase() || 'SM-' + randomUUID().slice(0, 8).toUpperCase();
      if (id) {
        const rows = await db('UPDATE products SET name=$3,sku=$4,cost=$5,price=$6,threshold=$7 WHERE tenant_id=$1 AND id=$2 AND NOT archived RETURNING id', id, name, sku, cost, price, threshold);
        if (!rows.length) fail('Product unavailable.', 404);
      } else {
        const [product] = await db('INSERT INTO products(tenant_id,name,sku,cost,price,threshold,stock) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id', name, sku, cost, price, threshold, stock);
        if (stock) await log(product.id, stock, 'Opening stock');
      }
      break;
    }
    case 'archive': {
      const rows = await db('UPDATE products SET archived=true WHERE tenant_id=$1 AND id=$2 AND NOT archived RETURNING id', id);
      if (!rows.length) fail('Product unavailable.', 404);
      break;
    }
    case 'adjust': {
      const rows = await db('UPDATE products SET stock=stock+$3 WHERE tenant_id=$1 AND id=$2 AND NOT archived AND stock+$3 BETWEEN 0 AND 1000000000 RETURNING id', id, change.delta);
      if (!rows.length) fail('Product unavailable or quantity exceeds allowed stock.');
      await log(id, change.delta, change.reason);
      break;
    }
    case 'order': {
      const inserted = await db('INSERT INTO orders(tenant_id,id,customer,phone,status,total) VALUES($1,$2,$3,$4,$5,0) ON CONFLICT DO NOTHING RETURNING id', id, change.customer, change.phone, change.status);
      if (!inserted.length) break;
      let total = 0n;
      for (const item of [...change.items].sort((a,b) => a.id.localeCompare(b.id))) {
        const [product] = await db('UPDATE products SET stock=stock-$3 WHERE tenant_id=$1 AND id=$2 AND NOT archived AND stock >= $3 RETURNING *', item.id, item.quantity);
        if (!product) fail('Insufficient stock. Refresh inventory and check your quantities.');
        await db('INSERT INTO order_items(tenant_id,order_id,product_id,name,sku,quantity,cost,price) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', id, item.id, product.name, product.sku, item.quantity, product.cost, product.price);
        total += BigInt(product.price) * BigInt(item.quantity);
        await log(item.id, -item.quantity, 'Order placed', id);
      }
      await db('UPDATE orders SET total=$3 WHERE tenant_id=$1 AND id=$2', id, total.toString());
      break;
    }
    case 'status': {
      const [order] = await db('SELECT status FROM orders WHERE tenant_id=$1 AND id=$2 FOR UPDATE', id);
      if (!order) fail('Order unavailable.', 404);
      if (order.status === change.status) break;
      if (order.status === 'Cancelled') fail('Cancelled orders cannot be reopened.');
      if (change.status === 'Cancelled') {
        const items = await db('SELECT product_id,quantity FROM order_items WHERE tenant_id=$1 AND order_id=$2 ORDER BY product_id', id);
        for (const item of items) {
          await db('UPDATE products SET stock=stock+$3 WHERE tenant_id=$1 AND id=$2', item.product_id, item.quantity);
          await log(item.product_id, item.quantity, 'Order cancelled', id);
        }
      }
      await db('UPDATE orders SET status=$3 WHERE tenant_id=$1 AND id=$2', id, change.status);
      break;
    }
  }
}
