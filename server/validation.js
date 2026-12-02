import { z } from 'zod';

const uuid = z.uuid();
const amount = z.number().int().min(0).max(100_000_000);
const count = z.number().int().min(0).max(1_000_000);
const name = z.string().trim().min(1).max(120);
const status = z.enum(['Paid', 'Pending']);

export const operation = z.discriminatedUnion('type', [
  z.object({ type: z.literal('setup'), name: z.string().trim().min(1).max(100) }),
  z.object({ type: z.literal('product'), id: uuid.optional(), name, sku: z.string().trim().max(40), cost: amount, price: amount, threshold: count, stock: count }),
  z.object({ type: z.literal('archive'), id: uuid }),
  z.object({ type: z.literal('adjust'), id: uuid, delta: z.number().int().min(-1_000_000).max(1_000_000).refine(n => n !== 0), reason: z.enum(['Restock', 'Damaged', 'Return', 'Correction']) }),
  z.object({ type: z.literal('order'), id: uuid, customer: name, phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,24}$/), status, items: z.array(z.object({ id: uuid, quantity: count.min(1) })).min(1).max(50).refine(items => new Set(items.map(i => i.id)).size === items.length) }),
  z.object({ type: z.literal('status'), id: uuid, status: z.enum(['Paid', 'Pending', 'Cancelled']) }),
]);
