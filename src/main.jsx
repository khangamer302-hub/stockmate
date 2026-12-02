import React, {useEffect,useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {createUserWithEmailAndPassword,GoogleAuthProvider,onAuthStateChanged,signInWithEmailAndPassword,signInWithPopup,signOut} from 'firebase/auth';
import {Activity, ArrowUpRight, Boxes, ChevronDown, CircleDollarSign, ClipboardList, Copy, LayoutDashboard, Menu, Package, Plus, Search, Settings, ShoppingCart, Store, TriangleAlert, Wallet, X} from 'lucide-react';
import {auth,workspace} from './auth';
import {dateKey,demoLoad,demoChange} from './demo';
import './style.css';

const money = cents => 'Rs ' + new Intl.NumberFormat('en-PK',{maximumFractionDigits:2}).format(Number(cents)/100);
const sum = (items,fn) => items.reduce((total,item) => total+Number(fn(item)),0);
const currentProducts = data => data.products.filter(p => !p.archived);
const stockStatus = p => p.stock===0?'Out of stock':p.stock<=p.threshold?'Low stock':'In stock';
const routes = [['Dashboard',LayoutDashboard],['Inventory',Package],['Orders',ShoppingCart],['Stock Logs',Activity],['Settings',Settings]];
const empty = {store:null,products:[],orders:[],logs:[]};
const dateLabel = key => new Date(key+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});

function App() {
  const [page,setPage] = useState('Dashboard');
  const [data,setData] = useState(demoLoad);
  const [user,setUser] = useState(null);
  const [modal,setModal] = useState(null);
  const [busy,setBusy] = useState(false);
  const [sidebar,setSidebar] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  useEffect(() => {
    if (!auth) return;
    let generation = 0;
    const stop = onAuthStateChanged(auth, next => {
      const request = ++generation;
      setUser(next);
      setError('');
      setModal(null);
      if (!next) {
        setData(demoLoad());
        setBusy(false);
        return;
      }
      setData(empty);
      setBusy(true);
      workspace(next).then(result => {
        if (request !== generation) return;
        setData({...empty,...result});
        if (!result.store) setModal({type:'setup'});
      }).catch(e => { if (request===generation) setError(e.message); })
        .finally(() => { if (request===generation) setBusy(false); });
    });
    return () => { generation++; stop(); };
  },[]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''),2500);
    return () => clearTimeout(timeout);
  },[notice]);
  const open = (type,item) => {setError('');setModal({type,item});};
  const go = next => {setPage(next);setSidebar(false);};
  async function save(change) {
    setBusy(true);
    setError('');
    try {
      const next = user ? await workspace(user,change) : demoChange(demoLoad(),change);
      setData({...empty,...next});
      setModal(null);
      setNotice('Changes saved');
      if (change.type==='order') {
        setPage('Orders');
        const created = next.orders.find(o => o.id===change.id);
        if (created) setModal({type:'invoice',item:created});
      }
    } catch(e) {setError(e.message);}
    finally {setBusy(false);}
  }
  async function enterDemo() {
    setError('');
    try {
      if (auth?.currentUser) await signOut(auth);
      setData(demoLoad());
      setPage('Dashboard');
      setSidebar(false);
      setModal(null);
    } catch {
      setError('Could not open the demo. Please try again.');
    }
  }
  async function loginWithGoogle() {
    if (!auth || busy) return;
    setBusy(true);
    setError('');
    try {
      await signInWithPopup(auth,new GoogleAuthProvider());
    } catch (error) {
      const messages = {
        'auth/operation-not-allowed': 'Google sign-in is currently unavailable.',
        'auth/unauthorized-domain': 'Google sign-in is not configured for this site.',
        'auth/popup-blocked': 'Allow pop-ups for this site and try again.',
        'auth/account-exists-with-different-credential': 'Sign in using the method you originally used for this email.',
      };
      if (error.code !== 'auth/popup-closed-by-user') {
        setError(messages[error.code] ?? 'Could not sign in with Google. Please try again.');
      }
      setBusy(false);
    }
  }
  async function login(event,register) {
    event.preventDefault();
    if (!auth) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await (register ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth,form.get('email'),form.get('password'));
    } catch(e) {
      setError(e.code==='auth/email-already-in-use'?'This email is already registered.':'Could not sign in. Check your email and password.');
      setBusy(false);
    }
  }
  const products = currentProducts(data);
  const tenant = data.store?.tenant_id;
  return <div className="app">
    <aside className={sidebar?'sidebar visible':'sidebar'}>
      <a className="brand" href="#" onClick={e=>{e.preventDefault();go('Dashboard');}}><span><Boxes size={23}/></span>StockMate<span className="brand-dot">.</span></a>
      <div className="side-content"><p className="side-label">WORKSPACE</p>
      {routes.map(([label,Icon])=><button key={label} className={page===label?'nav active':'nav'} onClick={()=>go(label)}><Icon size={19}/>{label}</button>)}</div>
      <div className="side-footer"><div className="store-icon"><Store size={18}/></div><div><strong>{data.store?.name ?? 'Your workspace'}</strong><small>{user?'Owner':'Demo workspace'}</small></div></div>
    </aside>
    <div className="main">
      <header className="top"><div className="top-left"><button className="icon menu" aria-label="Toggle navigation" onClick={()=>setSidebar(v=>!v)}><Menu size={20}/></button><Store size={17}/><strong>{data.store?.name ?? 'StockMate'}</strong>{tenant&&<button className="tenant" title="Copy tenant ID" onClick={async()=>{try {await navigator.clipboard.writeText(tenant);setNotice('Tenant ID copied');} catch {setNotice('Could not copy tenant ID');}}}>{tenant}<Copy size={13}/></button>}</div><button className="profile" onClick={()=>user?go('Settings'):open('login')}><span>{user?.email?.slice(0,2).toUpperCase()??'SM'}</span>{user?'Account':'Sign in'}<ChevronDown size={15}/></button></header>
      <main>
        {!modal&&error&&<p className="error" role="alert">{error}</p>}
        {data.store ? <>
        <section className="heading"><div><div className="date">{dateLabel(dateKey(new Date(),data.store.timezone))}</div><h1>{page==='Dashboard'?'Overview':page}</h1><p>{({Dashboard:'Track stock, sales and orders across your store.',Inventory:'Manage products, pricing and stock levels.',Orders:'Record sales and manage customer payments.','Stock Logs':'Review changes to your available stock.',Settings:'View your store and account details.'})[page]}</p></div><div className="actions"><button onClick={()=>open('product')}><Package size={17}/> Add product</button><button className="primary" onClick={()=>open('order')}><Plus size={19}/> New order</button></div></section>
        {!user&&<div className="demo"><span className="pulse"/><strong>Demo mode</strong><span>Changes are saved in this browser.</span>{auth&&<button onClick={()=>open('login')}>Open your own store <ArrowUpRight size={15}/></button>}</div>}
        {page==='Dashboard'&&<Dashboard data={data} products={products} go={go} open={open}/>}
        {page==='Inventory'&&<Inventory products={products} open={open}/>}
        {page==='Orders'&&<OrderTable orders={data.orders} open={open}/>}
        {page==='Stock Logs'&&<Panel title="Stock history"><Table headings={['Product','Reason','Change','Date']} rows={data.logs.map(l=>[l.name,l.reason,(l.delta>0?'+':'')+l.delta,dateLabel(dateKey(new Date(l.created_at),data.store.timezone))])} emptyText="Stock changes will appear here."/></Panel>}
        {page==='Settings'&&<Panel title="Workspace settings"><dl><dt>Store name</dt><dd>{data.store.name}</dd><dt>Tenant ID</dt><dd>{tenant}</dd><dt>Account</dt><dd>{user?.email ?? 'Local demo'}</dd></dl><div className="panel-actions"><button onClick={()=>user?signOut(auth):open('login')}>{user?'Sign out':'Sign in'}</button></div></Panel>}
        </> : <div className="no-data">{busy?'Loading workspace…':user&&<button onClick={enterDemo}>Continue with demo</button>}</div>}
      </main>
    </div>
    {modal&&<Modal modal={modal} data={data} products={products} setModal={setModal} save={save} login={login} loginWithGoogle={loginWithGoogle} enterDemo={enterDemo} busy={busy} error={error} clearError={()=>setError('')}/>}
    {notice&&<div className="toast" role="status">{notice}</div>}
  </div>;
}

function Panel({title,description,action,children}) {
  return <section className="panel"><header><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{action}</header>{children}</section>;
}
function Badge({value}) {return <span className={'badge '+({'Paid':'good','Pending':'warn','Cancelled':'bad','In stock':'good','Low stock':'warn','Out of stock':'bad'})[value]}>{value}</span>;}
function Table({headings,rows,emptyText='Nothing to display yet.'}) {
  return <div className="table-wrap"><table><thead><tr>{headings.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.length ? rows.map((cells,i)=><tr key={i}>{cells.map((cell,j)=><td key={j}>{cell}</td>)}</tr>) : <tr><td className="no-data" colSpan={headings.length}>{emptyText}</td></tr>}</tbody></table></div>;
}
function OrderTable({orders,open,action}) {
  return <Panel title="Orders" description="Customer sales and payment status" action={action}><Table headings={['Order','Customer','Date','Total','Status','Invoice']} rows={orders.map(o=>['#'+o.id.slice(0,8).toUpperCase(),o.customer,dateLabel(o.local_date),money(o.total),<Badge value={o.status}/>,<button className="text-button" onClick={()=>open('invoice',o)}>View invoice</button>])}/></Panel>;
}
function Dashboard({data,products,go,open}) {
  const today = dateKey(new Date(),data.store.timezone);
  const paid = data.orders.filter(o=>o.status==='Paid');
  const pending = data.orders.filter(o=>o.status==='Pending');
  const low = products.filter(p=>p.stock<=p.threshold).sort((a,b)=>a.stock-b.stock);
  const profit = orders => sum(orders,o=>o.total-sum(o.items,i=>i.cost*i.quantity));
  const stats = [
    ['Total products',products.length,Package,'purple','Active products'],
    ['Stock value',money(sum(products,p=>p.cost*p.stock)),Wallet,'green','At purchase cost'],
    ['Today’s orders',data.orders.filter(o=>o.local_date===today&&o.status!=='Cancelled').length,ClipboardList,'blue','Excludes cancellations'],
    ['Paid revenue',money(sum(paid,o=>o.total)),CircleDollarSign,'green','All paid orders'],
    ['Gross profit',money(profit(paid)),ArrowUpRight,'purple','Paid revenue less product cost'],
    ['Pending payments',money(sum(pending,o=>o.total)),ShoppingCart,'amber',pending.length+' open orders'],
  ];
  const months = Array.from({length:6},(_,i)=>{
    const [year,month] = today.split('-').map(Number);
    const date = new Date(Date.UTC(year,month-6+i,1));
    const key = date.toISOString().slice(0,7);
    const records = paid.filter(o=>o.local_date.startsWith(key));
    return [date.toLocaleDateString('en',{month:'short',timeZone:'UTC'}),sum(records,o=>o.total),profit(records)];
  });
  const max = Math.max(1,...months.flatMap(([,a,b])=>[a,Math.abs(b)]));
  const negative = months.some(([,a,b])=>b<0);
  return <>
    <div className="stats">{stats.map(([label,value,Icon,color,hint])=><div className="card" key={label}><div className="metric-head"><span className={'metric-icon '+color}><Icon size={19}/></span><span>{label}</span></div><strong>{value}</strong><small>{hint}</small></div>)}</div>
    <div className="dashboard-grid">
      <Panel title="Sales performance" description="Last 6 months · paid orders" action={<div className="legend"><span>Revenue</span><span>Profit</span></div>}>
        <div className={'chart '+(negative?'negative':'')} aria-label="Monthly sales and profit">{months.map(([label,revenue,profitValue])=><div className="month" key={label} title={label+' · Revenue '+money(revenue)+' · Profit '+money(profitValue)}><div className="bars"><span style={{height:100*revenue/max+'%'}}/><span className={profitValue<0?'loss':''} style={{height:100*Math.abs(profitValue)/max+'%'}}/></div><small>{label}</small></div>)}</div>
      </Panel>
      <Panel title="Low-stock alerts" description={low.length+' products need attention'} action={<span className="metric-icon amber"><TriangleAlert size={18}/></span>}>
        <div className="low-list">{low.length ? low.slice(0,4).map(p=><div key={p.id}><div className="product-icon"><Package size={18}/></div><div><strong>{p.name}</strong><small>{p.sku}</small></div><Badge value={stockStatus(p)}/></div>) : <p>All products are above their stock thresholds.</p>}</div>
        <div className="panel-actions"><button className="text-button" onClick={()=>go('Inventory')}>View inventory <ArrowUpRight size={15}/></button></div>
      </Panel>
    </div>
    <OrderTable orders={data.orders.slice(0,5)} open={open} action={<button className="text-button" onClick={()=>go('Orders')}>All orders <ArrowUpRight size={15}/></button>}/>
  </>;
}
function Inventory({products,open}) {
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('All stock');
  const shown=products.filter(p=>[p.name,p.sku].some(value=>value.toLowerCase().includes(search.trim().toLowerCase()))&&(filter==='All stock'||stockStatus(p)===filter));
  function exportCsv() {
    const quote = value => {
      let text=String(value);
      if (/^[\s]*[=+@-]/.test(text) && typeof value==='string') text="'"+text;
      return '"'+text.replaceAll('"','""')+'"';
    };
    const csv = [['Name','SKU','Cost (PKR)','Price (PKR)','Stock','Low-stock threshold'],...shown.map(p=>[p.name,p.sku,p.cost/100,p.price/100,p.stock,p.threshold])].map(row=>row.map(quote).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url; link.download='stockmate-inventory.csv'; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <Panel title="Products" description={shown.length+' products'} action={<button onClick={exportCsv}>Export CSV</button>}>
    <div className="filters"><label className="search"><Search size={17}/><input aria-label="Search products" placeholder="Search name or SKU" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Stock status" value={filter} onChange={e=>setFilter(e.target.value)}>{['All stock','In stock','Low stock','Out of stock'].map(x=><option key={x}>{x}</option>)}</select></div>
    <Table headings={['Product','SKU','Cost','Price','Margin','Stock','Status','Actions']} rows={shown.map(p=>[<strong>{p.name}</strong>,p.sku,money(p.cost),money(p.price),money(p.price-p.cost),p.stock,<Badge value={stockStatus(p)}/>,<div className="row-actions"><button className="text-button" onClick={()=>open('product',p)}>Edit</button><button className="text-button" onClick={()=>open('adjust',p)}>Adjust</button></div>])} emptyText="No products match your filters."/>
  </Panel>;
}
function Modal({modal,data,products,setModal,save,login,loginWithGoogle,enterDemo,busy,error,clearError}) {
  const dialog=useRef(null);
  const {type,item}=modal;
  const [register,setRegister]=useState(false);
  useEffect(()=>{dialog.current.showModal();},[]);
  const close=()=>{if (!busy) {clearError();setModal(null);}};
  const title={login:register?'Create an account':'Sign in',setup:'Create your store',product:item?'Edit product':'Add product',adjust:'Adjust stock',order:'New order',invoice:'Invoice',archive:'Archive product',cancel:'Cancel order'}[type];
  function submit(e) {
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const get=k=>String(f.get(k)??'').trim();
    if (type==='setup') save({type,name:get('name')});
    if (type==='product') save({type,id:item?.id,name:get('name'),sku:get('sku'),cost:Math.round(Number(get('cost'))*100),price:Math.round(Number(get('price'))*100),threshold:Number(get('threshold')),stock:Number(get('stock'))});
    if (type==='adjust') save({type,id:item.id,delta:Number(get('quantity'))*(get('direction')==='remove'?-1:1),reason:get('reason')});
    if (type==='archive') save({type,id:item.id});
    if (type==='cancel') save({type:'status',id:item.id,status:'Cancelled'});
  }
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();close();}} className={type==='invoice'?'invoice-dialog':''}>
    <header><h2>{title}</h2><button className="icon" aria-label="Close dialog" onClick={close} disabled={busy}><X size={20}/></button></header>
    {error&&<p className="error" role="alert">{error}</p>}
    {type==='login' && (auth ? <form onSubmit={e=>login(e,register)}>
      <label>Email<input name="email" type="email" autoComplete="email" required/></label><label>Password<input type="password" name="password" autoComplete={register?'new-password':'current-password'} minLength={6} required/></label>
      <button className="primary" disabled={busy}>{register?'Create account':'Sign in'}</button><button type="button" className="text-button" onClick={()=>{clearError();setRegister(v=>!v);}}>{register?'Already have an account? Sign in':'New to StockMate? Create an account'}</button>
      <button type="button" onClick={loginWithGoogle} disabled={busy}>Continue with Google</button>
    </form> : <p className="modal-copy">Live accounts will be available after Firebase and PostgreSQL are configured. You can run the complete inventory and order flow in the demo workspace.</p>)}
    {type==='login'&&<div className="panel-actions"><button type="button" onClick={enterDemo} disabled={busy}>Continue with demo</button></div>}
    {type==='order'&&<OrderForm products={products} save={save} busy={busy}/>}
    {type==='invoice'&&<Invoice order={item} store={data.store} save={save} busy={busy} confirmCancel={()=>setModal({type:'cancel',item})}/>}
    {!['login','order','invoice'].includes(type)&&<form onSubmit={submit} key={type}>
      {type==='setup'&&<label>Store name<input name="name" maxLength={100} required/></label>}
      {type==='product'&&<>
        <label>Product name<input name="name" defaultValue={item?.name} maxLength={120} required/></label>
        <label>SKU<input name="sku" defaultValue={item?.sku} placeholder="Leave blank to generate" maxLength={40}/></label>
        <div className="form-grid"><NumberField name="cost" label="Cost price (Rs)" value={(item?.cost??0)/100} step="0.01" max={1000000}/><NumberField name="price" label="Selling price (Rs)" value={(item?.price??0)/100} step="0.01" max={1000000}/></div>
        <div className="form-grid">{!item&&<NumberField name="stock" label="Opening stock" value={0}/>}<NumberField name="threshold" label="Low-stock threshold" value={item?.threshold??5}/></div>
        {item&&<button type="button" className="text-button danger" onClick={()=>setModal({type:'archive',item})}>Archive product</button>}
      </>}
      {type==='adjust'&&<><p>{item.name} · {item.stock} available</p><div className="form-grid"><label>Direction<select name="direction"><option value="add">Add stock</option><option value="remove">Remove stock</option></select></label><NumberField name="quantity" label="Quantity" value={1} min={1}/></div><label>Reason<select name="reason">{['Restock','Damaged','Return','Correction'].map(x=><option key={x}>{x}</option>)}</select></label></>}
      {type==='archive'&&<p>Archive {item.name}? Existing invoices will retain its details.</p>}
      {type==='cancel'&&<p>Cancel this order and return its items to inventory?</p>}
      <button className="primary" disabled={busy}>{busy?'Saving…':type==='cancel'?'Cancel order':type==='archive'?'Archive':type==='setup'?'Create store':'Save changes'}</button>
    </form>}
  </dialog>;
}
function NumberField({name,label,value,min=0,max=1000000,step=1}) {
  return <label>{label}<input name={name} type="number" min={min} max={max} step={step} defaultValue={value} required/></label>;
}
function OrderForm({products,save,busy}) {
  const [cart,setCart]=useState({});
  const [requestId]=useState(()=>crypto.randomUUID());
  const available=products.filter(p=>p.stock>0);
  const lines=available.filter(p=>p.id in cart);
  const total=sum(lines,p=>p.price*Number(cart[p.id]));
  const valid=lines.length>0&&lines.every(p=>Number.isInteger(Number(cart[p.id]))&&Number(cart[p.id])>=1&&Number(cart[p.id])<=p.stock);
  function submit(e) {
    e.preventDefault();
    if (!valid) return;
    const f=new FormData(e.currentTarget);
    save({type:'order',id:requestId,customer:String(f.get('customer')).trim(),phone:String(f.get('phone')).trim(),status:f.get('status'),items:lines.map(p=>({id:p.id,quantity:Number(cart[p.id])}))});
  }
  return <form onSubmit={submit}>
    <div className="form-grid"><label>Customer name<input name="customer" maxLength={120} required/></label><label>Phone<input name="phone" type="tel" placeholder="+923001234567" minLength={7} maxLength={24} required/></label></div>
    <label>Payment status<select name="status"><option>Pending</option><option>Paid</option></select></label>
    <label>Product<select aria-label="Product" value="" onChange={e=>{const id=e.target.value;if (id) setCart({...cart,[id]:1});}}><option value="">{available.length?'Select a product':'No stock available'}</option>{available.filter(p=>!(p.id in cart)).map(p=><option key={p.id} value={p.id}>{p.name} · {p.stock} available</option>)}</select></label>
    {lines.map(p=><div className="line" key={p.id}><span>{p.name}<small>{money(p.price)} each</small></span><input aria-label={p.name+' quantity'} type="number" min={1} max={p.stock} step={1} required value={cart[p.id]} onChange={e=>setCart({...cart,[p.id]:e.target.value})}/><button className="icon" type="button" aria-label={'Remove '+p.name} onClick={()=>setCart(Object.fromEntries(Object.entries(cart).filter(([id])=>id!==p.id)))}><X size={17}/></button></div>)}
    <div className="line"><strong>Total</strong><strong>{money(total)}</strong></div>
    <button className="primary" disabled={busy||!valid}>{busy?'Saving…':'Create order'}</button>
  </form>;
}
function Invoice({order:o,store,save,busy,confirmCancel}) {
  const ref='#'+o.id.slice(0,8).toUpperCase();
  const phone=o.phone.startsWith('+')?o.phone.replace(/[^0-9]/g,''):'';
  const message=[store.name+' · Invoice '+ref,'Customer: '+o.customer,...o.items.map(i=>i.name+' × '+i.quantity+' · '+money(i.price*i.quantity)),'Total: '+money(o.total),'Status: '+o.status].join('\n');
  return <div className="invoice">
    <div className="invoice-meta"><div><h3>{store.name}</h3><p>Invoice {ref} · {dateLabel(o.local_date)}</p></div><Badge value={o.status}/></div>
    <p><strong>{o.customer}</strong><br/>{o.phone}</p>
    <Table headings={['Item','Qty','Unit price','Amount']} rows={o.items.map(i=>[i.name,i.quantity,money(i.price),money(i.price*i.quantity)])}/>
    <div className="line"><strong>Total</strong><strong>{money(o.total)}</strong></div>
    <div className="invoice-actions"><button className="primary" onClick={()=>window.print()}>Print / Save PDF</button><a className="button" href={'https://wa.me/'+phone+'?text='+encodeURIComponent(message)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
      {o.status!=='Cancelled'&&<><button disabled={busy} onClick={()=>save({type:'status',id:o.id,status:o.status==='Paid'?'Pending':'Paid'})}>{o.status==='Paid'?'Mark pending':'Mark paid'}</button><button className="danger" disabled={busy} onClick={confirmCancel}>Cancel order</button></>}
    </div>
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
