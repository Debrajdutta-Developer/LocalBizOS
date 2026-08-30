import { FormEvent, useEffect, useState } from 'react'
import {
  BadgeIndianRupee, BarChart3, Boxes, Building2, ChevronRight, FileBarChart,
  Globe2, LayoutDashboard, LogOut, Menu, PackagePlus, Plus, ReceiptIndianRupee,
  RefreshCw, Search, Settings, Sparkles, UserRoundPlus, Users, WalletCards, X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'

type View = 'overview' | 'billing' | 'customers' | 'products' | 'expenses' | 'reports' | 'website' | 'settings'
type Customer = { id:string; name:string; phone:string; email:string; address:string; gstin:string }
type Product = { id:string; name:string; sku:string; unit:string; salePrice:number; purchasePrice:number; stock:number; lowStock:number; taxRate:number }
type Invoice = { id:string; invoiceNo:string; customerName:string; subtotal:number; taxTotal:number; discount:number; total:number; paid:number; status:string; paymentMode:string; createdAt:string }
type Expense = { id:string; category:string; note:string; amount:number; paymentMode:string; createdAt:string }
type Summary = { sales?:number; collected?:number; due?:number; expenses?:number; profit?:number; customers?:number; invoices?:number; lowStock?:number }

async function api<T>(path:string, options:RequestInit = {}):Promise<T> {
  const token = sessionStorage.getItem('localbiz-admin-token-v3')
  const res = await fetch(path, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

const nav:[View,string,any][] = [
  ['overview','Overview',LayoutDashboard],
  ['billing','Billing & GST',ReceiptIndianRupee],
  ['customers','Customers',Users],
  ['products','Products & Stock',Boxes],
  ['expenses','Expenses',WalletCards],
  ['reports','Reports',FileBarChart],
  ['website','Website Studio',Globe2],
  ['settings','Settings',Settings],
]

export function BusinessOS() {
  const navigate = useNavigate()
  const [view,setView] = useState<View>('overview')
  const [open,setOpen] = useState(false)
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState('')
  const [summary,setSummary] = useState<Summary>({})
  const [customers,setCustomers] = useState<Customer[]>([])
  const [products,setProducts] = useState<Product[]>([])
  const [invoices,setInvoices] = useState<Invoice[]>([])
  const [expenses,setExpenses] = useState<Expense[]>([])

  async function load() {
    const token = sessionStorage.getItem('localbiz-admin-token-v3')
    if (!token) { navigate('/admin'); return }
    setLoading(true); setError('')
    try {
      const [s,c,p,i,e] = await Promise.all([
        api<Summary>('/api/admin/summary'),
        api<Customer[]>('/api/admin/customers'),
        api<Product[]>('/api/admin/products'),
        api<Invoice[]>('/api/admin/invoices'),
        api<Expense[]>('/api/admin/expenses'),
      ])
      setSummary(s); setCustomers(c); setProducts(p); setInvoices(i); setExpenses(e)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load workspace')
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])
  function logout() { sessionStorage.removeItem('localbiz-admin-token-v3'); navigate('/admin') }

  return <div className="min-h-screen bg-[#f4f5f7] text-slate-950">
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-50 w-[280px] bg-[#08090b] text-white transition-transform lg:static lg:translate-x-0 ${open?'translate-x-0':'-translate-x-full'}`}>
        <div className="flex h-20 items-center gap-3 px-5">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-black"><Sparkles className="h-5 w-5"/></div>
          <div><div className="font-black tracking-tight">LocalBizOS</div><div className="text-[11px] text-slate-500">Business operating system</div></div>
          <button onClick={()=>setOpen(false)} className="ml-auto lg:hidden"><X className="h-5 w-5"/></button>
        </div>
        <div className="mx-4 rounded-2xl border border-white/10 bg-white/[.05] p-3">
          <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600"><Building2 className="h-4 w-4"/></div><div><p className="text-sm font-semibold">My Business</p><p className="text-[11px] text-emerald-400">● Workspace active</p></div></div>
        </div>
        <nav className="mt-5 px-3">
          {nav.map(([key,label,Icon]) => <button key={key} onClick={()=>{setView(key);setOpen(false)}} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${view===key?'bg-white text-black':'text-slate-400 hover:bg-white/[.06] hover:text-white'}`}><Icon className="h-4 w-4"/><span>{label}</span>{view===key&&<ChevronRight className="ml-auto h-4 w-4"/>}</button>)}
        </nav>
        <div className="absolute bottom-4 left-3 right-3"><button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400 hover:bg-red-500/10 hover:text-red-300"><LogOut className="h-4 w-4"/> Sign out</button></div>
      </aside>
      {open && <button onClick={()=>setOpen(false)} className="fixed inset-0 z-40 bg-black/30 lg:hidden"/>}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#f4f5f7]/90 backdrop-blur-xl">
          <div className="flex h-20 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button onClick={()=>setOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white lg:hidden"><Menu className="h-4 w-4"/></button>
            <div><p className="text-sm font-semibold">{nav.find(n=>n[0]===view)?.[1]}</p><p className="text-xs text-slate-500">Run the whole business from one place</p></div>
            <div className="ml-auto flex items-center gap-2"><div className="relative hidden md:block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input className="h-10 w-56 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm" placeholder="Search workspace"/></div><button onClick={load} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white"><RefreshCw className={`h-4 w-4 ${loading?'animate-spin':''}`}/></button></div>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8">
          {error && <div className="mb-5 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {view==='overview' && <Overview summary={summary} invoices={invoices} products={products} setView={setView}/>} 
          {view==='billing' && <Billing customers={customers} products={products} invoices={invoices} reload={load}/>} 
          {view==='customers' && <Customers customers={customers} reload={load}/>} 
          {view==='products' && <Products products={products} reload={load}/>} 
          {view==='expenses' && <Expenses expenses={expenses} reload={load}/>} 
          {view==='reports' && <Reports summary={summary} invoices={invoices} expenses={expenses}/>} 
          {view==='website' && <WebsiteStudio/>}
          {view==='settings' && <SettingsView/>}
        </main>
      </div>
    </div>
  </div>
}

function Overview({summary,invoices,products,setView}:{summary:Summary;invoices:Invoice[];products:Product[];setView:(v:View)=>void}) {
  const cards = [
    ['Sales',summary.sales||0,BadgeIndianRupee],
    ['Collected',summary.collected||0,WalletCards],
    ['Due',summary.due||0,ReceiptIndianRupee],
    ['Profit',summary.profit||0,BarChart3],
  ] as const
  return <div className="mx-auto max-w-[1500px]">
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[.22em] text-blue-600">Command center</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Everything important. One workspace.</h1><p className="mt-2 text-slate-500">Billing, GST, inventory, customers, money and reports—without switching apps.</p></div><button onClick={()=>setView('billing')} className="inline-flex w-fit items-center gap-2 rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4"/> New invoice</button></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label,value,Icon])=><article key={label} className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100"><Icon className="h-4 w-4"/></span><span className="text-3xl font-semibold tracking-[-.04em]">₹{Number(value).toLocaleString('en-IN')}</span></div><p className="mt-5 text-sm font-semibold">{label}</p></article>)}</div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_.85fr]"><section className="overflow-hidden rounded-[28px] bg-[#090a0c] p-7 text-white shadow-2xl"><p className="text-xs font-bold uppercase tracking-[.2em] text-slate-500">Business pulse</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.045em]">Money, stock and tax at a glance.</h2><p className="mt-3 max-w-xl leading-7 text-slate-400">Your daily control room instead of separate Excel sheets, billing apps and ledgers.</p><div className="mt-8 grid grid-cols-3 gap-3"><Mini label="Invoices" value={String(summary.invoices??invoices.length)}/><Mini label="Low stock" value={String(summary.lowStock??products.filter(p=>p.stock<=p.lowStock).length)}/><Mini label="Expenses" value={`₹${Number(summary.expenses||0).toLocaleString('en-IN')}`}/></div></section><section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm"><p className="text-xs font-bold uppercase tracking-[.18em] text-slate-400">Quick actions</p><div className="mt-4 space-y-2"><Quick icon={ReceiptIndianRupee} text="Create GST invoice" onClick={()=>setView('billing')}/><Quick icon={PackagePlus} text="Add stock or product" onClick={()=>setView('products')}/><Quick icon={UserRoundPlus} text="Add customer" onClick={()=>setView('customers')}/><Quick icon={FileBarChart} text="Open reports" onClick={()=>setView('reports')}/></div></section></div>
  </div>
}

function Billing({customers,products,invoices,reload}:{customers:Customer[];products:Product[];invoices:Invoice[];reload:()=>void}) {
  const [customerName,setCustomerName]=useState('Walk-in customer'); const [productId,setProductId]=useState(''); const [qty,setQty]=useState(1); const [discount,setDiscount]=useState(0); const [paid,setPaid]=useState(0); const [message,setMessage]=useState('')
  const product=products.find(p=>p.id===productId)
  async function submit(e:FormEvent){e.preventDefault();if(!product){setMessage('Select a product');return}setMessage('Creating…');try{await api('/api/admin/invoices',{method:'POST',body:JSON.stringify({customerName,discount,paid,paymentMode:'UPI',items:[{productId:product.id,name:product.name,qty,price:product.salePrice,taxRate:product.taxRate}]})});setMessage('Invoice created ✓');await reload()}catch(err){setMessage(err instanceof Error?err.message:'Could not create invoice')}}
  return <Page title="Billing & GST" text="Create GST-ready invoices with stock deduction, dues and payment status."><div className="grid gap-6 xl:grid-cols-[.9fr_1.1fr]"><form onSubmit={submit} className="rounded-[26px] border border-slate-200 bg-white p-6 shadow-sm"><h3 className="font-semibold">New invoice</h3><div className="mt-5 grid gap-4"><Field label="Customer"><input className="input" value={customerName} onChange={e=>setCustomerName(e.target.value)} list="customers"/><datalist id="customers">{customers.map(c=><option key={c.id} value={c.name}/>)}</datalist></Field><Field label="Product"><select className="input" value={productId} onChange={e=>setProductId(e.target.value)} required><option value="">Select item</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · ₹{p.salePrice} · GST {p.taxRate}%</option>)}</select></Field><div className="grid grid-cols-3 gap-3"><Field label="Qty"><input className="input" type="number" min="0.001" step="0.001" value={qty} onChange={e=>setQty(Number(e.target.value))}/></Field><Field label="Discount"><input className="input" type="number" value={discount} onChange={e=>setDiscount(Number(e.target.value))}/></Field><Field label="Paid"><input className="input" type="number" value={paid} onChange={e=>setPaid(Number(e.target.value))}/></Field></div><button className="h-12 rounded-xl bg-black font-semibold text-white">Create invoice</button>{message&&<p className="text-sm text-slate-500">{message}</p>}</div></form><Table title="Invoices" rows={invoices.map(i=>[i.invoiceNo,i.customerName,`₹${i.total.toLocaleString('en-IN')}`,i.status])}/></div></Page>
}

function Customers({customers,reload}:{customers:Customer[];reload:()=>void}) {
  const [f,setF]=useState({name:'',phone:'',email:'',gstin:''})
  async function submit(e:FormEvent){e.preventDefault();await api('/api/admin/customers',{method:'POST',body:JSON.stringify(f)});setF({name:'',phone:'',email:'',gstin:''});reload()}
  return <Page title="Customers & parties" text="Keep contact, GSTIN and ledger-ready party records."><form onSubmit={submit} className="mb-6 grid gap-3 rounded-[24px] border border-slate-200 bg-white p-5 sm:grid-cols-4"><input className="input" placeholder="Name" value={f.name} onChange={e=>setF({...f,name:e.target.value})}/><input className="input" placeholder="Phone" value={f.phone} onChange={e=>setF({...f,phone:e.target.value})}/><input className="input" placeholder="GSTIN" value={f.gstin} onChange={e=>setF({...f,gstin:e.target.value})}/><button className="rounded-xl bg-black text-white">Add customer</button></form><Table title="Customers" rows={customers.map(c=>[c.name,c.phone||'—',c.gstin||'No GSTIN'])}/></Page>
}

function Products({products,reload}:{products:Product[];reload:()=>void}) {
  const [f,setF]=useState({name:'',sku:'',salePrice:0,purchasePrice:0,stock:0,taxRate:18})
  async function submit(e:FormEvent){e.preventDefault();await api('/api/admin/products',{method:'POST',body:JSON.stringify(f)});setF({name:'',sku:'',salePrice:0,purchasePrice:0,stock:0,taxRate:18});reload()}
  return <Page title="Products & stock" text="Track inventory, prices, GST rates and low-stock levels."><form onSubmit={submit} className="mb-6 grid gap-3 rounded-[24px] border border-slate-200 bg-white p-5 sm:grid-cols-3"><input className="input" placeholder="Product name" value={f.name} onChange={e=>setF({...f,name:e.target.value})}/><input className="input" placeholder="SKU" value={f.sku} onChange={e=>setF({...f,sku:e.target.value})}/><input className="input" type="number" placeholder="Sale price" value={f.salePrice} onChange={e=>setF({...f,salePrice:Number(e.target.value)})}/><input className="input" type="number" placeholder="Purchase price" value={f.purchasePrice} onChange={e=>setF({...f,purchasePrice:Number(e.target.value)})}/><input className="input" type="number" placeholder="Stock" value={f.stock} onChange={e=>setF({...f,stock:Number(e.target.value)})}/><div className="flex gap-2"><input className="input min-w-0" type="number" placeholder="GST %" value={f.taxRate} onChange={e=>setF({...f,taxRate:Number(e.target.value)})}/><button className="rounded-xl bg-black px-5 text-white">Add</button></div></form><Table title="Inventory" rows={products.map(p=>[p.name,p.sku||'—',`${p.stock} ${p.unit}`,`₹${p.salePrice}`])}/></Page>
}

function Expenses({expenses,reload}:{expenses:Expense[];reload:()=>void}) {
  const [f,setF]=useState({category:'General',note:'',amount:0,paymentMode:'CASH'})
  async function submit(e:FormEvent){e.preventDefault();await api('/api/admin/expenses',{method:'POST',body:JSON.stringify(f)});setF({category:'General',note:'',amount:0,paymentMode:'CASH'});reload()}
  return <Page title="Expenses" text="Record business spending and keep profit calculations current."><form onSubmit={submit} className="mb-6 grid gap-3 rounded-[24px] border border-slate-200 bg-white p-5 sm:grid-cols-4"><input className="input" placeholder="Category" value={f.category} onChange={e=>setF({...f,category:e.target.value})}/><input className="input" placeholder="Note" value={f.note} onChange={e=>setF({...f,note:e.target.value})}/><input className="input" type="number" placeholder="Amount" value={f.amount} onChange={e=>setF({...f,amount:Number(e.target.value)})}/><button className="rounded-xl bg-black text-white">Add expense</button></form><Table title="Expense history" rows={expenses.map(e=>[e.category,e.note||'—',`₹${e.amount.toLocaleString('en-IN')}`,e.paymentMode])}/></Page>
}

function Reports({summary,invoices,expenses}:{summary:Summary;invoices:Invoice[];expenses:Expense[]}) {
  return <Page title="Reports" text="Sales, collections, dues, expenses and GST-ready summaries in one place."><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><ReportCard label="Sales" value={summary.sales||0}/><ReportCard label="Collected" value={summary.collected||0}/><ReportCard label="Due" value={summary.due||0}/><ReportCard label="Expenses" value={summary.expenses||0}/></div><div className="mt-6 grid gap-6 xl:grid-cols-2"><Table title="Recent invoices" rows={invoices.slice(0,10).map(i=>[i.invoiceNo,i.customerName,`GST ₹${i.taxTotal.toFixed(2)}`,`₹${i.total}`])}/><Table title="Recent expenses" rows={expenses.slice(0,10).map(e=>[e.category,e.note||'—',e.paymentMode,`₹${e.amount}`])}/></div></Page>
}

function WebsiteStudio(){return <Page title="Website Studio" text="Build the public-facing site separately from the operating system."><div className="overflow-hidden rounded-[30px] border border-slate-200 bg-white"><div className="relative h-[360px] overflow-hidden bg-black"><img src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1600&q=85" className="h-full w-full object-cover opacity-60 transition duration-700 hover:scale-105" alt="Interactive business website preview"/><div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent"/><div className="absolute bottom-0 p-7 text-white"><p className="text-xs font-bold uppercase tracking-[.2em] text-blue-300">Interactive public experience</p><h3 className="mt-3 text-3xl font-semibold">Photos, motion and conversion-focused sections.</h3><p className="mt-2 max-w-xl text-slate-300">Use this module later to configure each business website without hardcoded demo content.</p></div></div></div></Page>}
function SettingsView(){return <Page title="Settings" text="Business profile, tax setup, invoice preferences, payment collection and integrations will live here."><div className="rounded-[24px] border border-slate-200 bg-white p-6"><p className="font-semibold">Workspace foundation ready</p><p className="mt-2 text-sm leading-6 text-slate-500">Next: GST state/place-of-supply rules, suppliers, purchase OCR, QR payments, Excel/Tally export and WhatsApp assistant.</p></div></Page>}

function Page({title,text,children}:{title:string;text:string;children:React.ReactNode}){return <div className="mx-auto max-w-[1500px]"><div className="mb-7"><h1 className="text-3xl font-semibold tracking-[-.04em]">{title}</h1><p className="mt-2 text-slate-500">{text}</p></div>{children}</div>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label><span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>{children}</label>}
function Mini({label,value}:{label:string;value:string}){return <div className="rounded-2xl border border-white/10 bg-white/[.05] p-4"><p className="text-xl font-semibold">{value}</p><p className="mt-1 text-xs text-slate-500">{label}</p></div>}
function Quick({icon:Icon,text,onClick}:{icon:any;text:string;onClick:()=>void}){return <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 p-3 text-left hover:bg-slate-50"><span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100"><Icon className="h-4 w-4"/></span><span className="text-sm font-semibold">{text}</span><ChevronRight className="ml-auto h-4 w-4 text-slate-300"/></button>}
function ReportCard({label,value}:{label:string;value:number}){return <div className="rounded-[22px] border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-semibold">₹{Number(value).toLocaleString('en-IN')}</p></div>}
function Table({title,rows}:{title:string;rows:string[][]}){return <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-white"><div className="border-b border-slate-100 px-5 py-4 font-semibold">{title}</div><div className="divide-y divide-slate-100">{rows.map((row,i)=><div key={i} className="grid gap-2 px-5 py-4 text-sm sm:grid-cols-4">{row.map((cell,j)=><div key={j} className={j===0?'font-semibold':'text-slate-500'}>{cell}</div>)}</div>)}{!rows.length&&<Empty text="No data yet"/>}</div></section>}
function Empty({text}:{text:string}){return <div className="p-8 text-center text-sm text-slate-400">{text}</div>}
