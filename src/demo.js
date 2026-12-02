const catalog = [
  ['Everyday Tote', 'SM-1001', 125000, 240000, 24, 5],
  ['Ceramic Mug', 'SM-1002', 58000, 115000, 4, 5],
  ['Linen Notebook', 'SM-1003', 46000, 95000, 18, 5],
  ['Glass Water Bottle', 'SM-1004', 88000, 165000, 2, 4],
  ['Canvas Pouch', 'SM-1005', 37000, 85000, 36, 5],
  ['Desk Organizer', 'SM-1006', 120000, 215000, 0, 5],
];
export function dateKey(date = new Date(), timezone = 'Asia/Karachi') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: timezone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(date).map(p => [p.type,p.value]));
  return [parts.year,parts.month,parts.day].join('-');
}
export function demoSeed() {
  const products = catalog.map(([name,sku,cost,price,stock,threshold],i) => ({id:String(i+1),name,sku,cost,price,stock,threshold}));
  const orders = Array.from({length:15},(_,i) => {
    const product = products[i % 5];
    const item = {...product, quantity: 1 + i % 4};
    const date = new Date();
    if (i > 2) date.setDate(1), date.setMonth(date.getMonth() - ((i - 3) % 6));
    return {id:String(1045-i),customer:['Ayesha Khan','Hamza Ali','Sara Ahmed','Bilal Malik'][i%4],phone:'+923001234567',status:i%4===1?'Pending':'Paid',items:[item],total:item.price*item.quantity,created_at:date.toISOString(),local_date:dateKey(date)};
  }).sort((a,b) => b.created_at.localeCompare(a.created_at));
  return {store:{name:'Studio Supply Co.',tenant_id:'store_demo_001',timezone:'Asia/Karachi'},products,orders,logs:[]};
}
export function demoLoad() {
  try { return JSON.parse(localStorage.getItem('stockmate-demo-v1')) ?? demoSeed(); } catch { return demoSeed(); }
}
export function demoChange(previous, change) {
  const data = structuredClone(previous);
  const product = data.products.find(p => p.id === change.id);
  const order = data.orders.find(o => o.id === change.id);
  const log = (p, delta, reason) => data.logs.unshift({id:crypto.randomUUID(),name:p.name,delta,reason,created_at:new Date().toISOString()});
  if (change.type === 'product') {
    const sku = change.sku.trim().toUpperCase() || 'SM-' + crypto.randomUUID().slice(0,8).toUpperCase();
    if (data.products.some(p => p.sku === sku && p.id !== change.id)) throw new Error('That SKU is already in use.');
    const fields = {name:change.name,sku,cost:change.cost,price:change.price,threshold:change.threshold};
    if (product) Object.assign(product, fields);
    else {
      const created = {...fields, id:crypto.randomUUID(),stock:change.stock};
      data.products.push(created);
      if (created.stock) log(created,created.stock,'Opening stock');
    }
  }
  if (change.type === 'archive') product.archived = true;
  if (change.type === 'adjust') {
    if (product.stock + change.delta < 0) throw new Error('Quantity exceeds available stock.');
    product.stock += change.delta;
    log(product,change.delta,change.reason);
  }
  if (change.type === 'order' && !order) {
    const items = change.items.map(({id,quantity}) => {
      const p = data.products.find(product => product.id === id && !product.archived);
      if (!p || p.stock < quantity) throw new Error('Insufficient stock.');
      p.stock -= quantity;
      log(p,-quantity,'Order placed');
      return {id,name:p.name,sku:p.sku,price:p.price,cost:p.cost,quantity};
    });
    data.orders.unshift({...change,items,total:items.reduce((sum,i) => sum+i.price*i.quantity,0),created_at:new Date().toISOString(),local_date:dateKey()});
  }
  if (change.type === 'status' && order.status !== change.status) {
    if (order.status === 'Cancelled') throw new Error('Cancelled orders cannot be reopened.');
    if (change.status === 'Cancelled') for (const item of order.items) {
      const p = data.products.find(product => product.id === item.id);
      p.stock += item.quantity;
      log(p,item.quantity,'Order cancelled');
    }
    order.status = change.status;
  }
  localStorage.setItem('stockmate-demo-v1',JSON.stringify(data));
  return data;
}
