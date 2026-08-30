import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight, CalendarDays, CheckCircle2, ChevronRight, Clock3, Coffee,
  LayoutDashboard, MapPin, Menu, MessageCircle, Phone, ShieldCheck, Sparkles,
  Star, TrendingUp, Users, X, UtensilsCrossed, Wifi, Zap
} from 'lucide-react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { LoginPage } from '@/components/ui/sign-in-page'

type Lead = { id: string; name: string; need: string; status: string; createdAt: string }
type Booking = { id: string; name: string; phone: string; service: string; date: string; time: string; status: string; createdAt: string }

const services = [
  { icon: Coffee, title: 'Signature Breakfast', text: 'A polished Bengali breakfast experience with fresh ingredients and fast service.', price: 'From ₹149' },
  { icon: UtensilsCrossed, title: 'Celebration Table', text: 'Reserved seating, curated setup and attentive service for birthdays and gatherings.', price: 'From ₹699' },
  { icon: MessageCircle, title: 'Quick Order', text: 'Order directly on WhatsApp, confirm fast and avoid unnecessary waiting.', price: 'Instant reply' },
]

const reviews = [
  ['AR', 'Ananya Roy', 'Beautiful place, fast response and the booking process felt effortless.'],
  ['SD', 'Sourav Das', 'The whole experience feels much more premium than a normal local café website.'],
  ['PM', 'Priya Mondal', 'Booked in less than a minute and got confirmation quickly. Really convenient.'],
]

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = sessionStorage.getItem('localbiz-admin-token-v3')
  const response = await fetch(path, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

function Home() {
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [leadName, setLeadName] = useState('')
  const [leadNeed, setLeadNeed] = useState('')
  const [leadState, setLeadState] = useState('')
  const [booking, setBooking] = useState({ name: '', phone: '', service: 'Signature Breakfast', date: '', time: '' })
  const [bookingState, setBookingState] = useState('')

  async function submitLead(e: FormEvent) {
    e.preventDefault(); setLeadState('Sending…')
    try {
      await api('/api/leads', { method: 'POST', body: JSON.stringify({ name: leadName, need: leadNeed }) })
      setLeadState('Enquiry received ✓'); setLeadName(''); setLeadNeed('')
    } catch { setLeadState('Could not save. Please try again.') }
  }

  async function submitBooking(e: FormEvent) {
    e.preventDefault(); setBookingState('Saving…')
    try {
      await api('/api/bookings', { method: 'POST', body: JSON.stringify(booking) })
      setBookingState('Booking request received ✓')
      setBooking({ name: '', phone: '', service: 'Signature Breakfast', date: '', time: '' })
    } catch { setBookingState('Could not save. Please try again.') }
  }

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-950 selection:bg-blue-200">
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between rounded-2xl border border-white/70 bg-white/80 px-4 shadow-[0_10px_40px_rgba(15,23,42,.08)] backdrop-blur-2xl sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 font-black tracking-tight">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-950 text-white shadow-lg"><Sparkles className="h-4 w-4"/></span>
            <span>Shonar Bangla <span className="text-blue-600">Café</span></span>
          </a>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#experience" className="transition hover:text-slate-950">Experience</a>
            <a href="#services" className="transition hover:text-slate-950">Menu</a>
            <a href="#booking" className="transition hover:text-slate-950">Booking</a>
            <a href="#reviews" className="transition hover:text-slate-950">Reviews</a>
          </nav>
          <div className="hidden items-center gap-2 sm:flex">
            <button onClick={() => navigate('/admin')} className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Admin</button>
            <a href="https://wa.me/919000000000" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-slate-800"><MessageCircle className="h-4 w-4"/> WhatsApp</a>
          </div>
          <button onClick={() => setMenuOpen(v=>!v)} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 sm:hidden" aria-label="Menu">{menuOpen ? <X className="h-5 w-5"/> : <Menu className="h-5 w-5"/>}</button>
        </div>
        {menuOpen && <div className="mx-auto mt-2 max-w-7xl rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:hidden"><div className="grid gap-1 text-sm font-medium"><a onClick={()=>setMenuOpen(false)} href="#services" className="rounded-xl px-4 py-3 hover:bg-slate-50">Menu</a><a onClick={()=>setMenuOpen(false)} href="#booking" className="rounded-xl px-4 py-3 hover:bg-slate-50">Booking</a><button onClick={()=>navigate('/admin')} className="rounded-xl px-4 py-3 text-left hover:bg-slate-50">Admin</button></div></div>}
      </header>

      <main id="top">
        <section className="relative overflow-hidden bg-[#08111f] px-5 pb-16 pt-32 text-white sm:pb-20 sm:pt-36 lg:px-8 lg:pb-24">
          <div className="absolute inset-0 bg-grid opacity-40"/>
          <div className="absolute left-[-10rem] top-40 h-[30rem] w-[30rem] rounded-full bg-blue-600/20 blur-[110px]"/>
          <div className="absolute right-[-6rem] top-20 h-[26rem] w-[26rem] rounded-full bg-cyan-400/10 blur-[100px]"/>
          <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[1.03fr_.97fr]">
            <div>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.06] px-3.5 py-2 text-xs font-medium text-slate-200 backdrop-blur-xl"><span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,.9)]"/> Open today · 8:00 AM – 10:00 PM</div>
              <h1 className="max-w-4xl text-[3.2rem] font-semibold leading-[.97] tracking-[-.055em] sm:text-6xl lg:text-[5rem]">A local café<br/><span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-white bg-clip-text text-transparent">that feels world-class.</span></h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">Discover favourites, reserve your table and message us instantly through one beautifully simple experience.</p>
              <div className="mt-8 flex flex-wrap gap-3"><a href="#booking" className="group inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3.5 font-semibold text-slate-950 shadow-xl transition hover:-translate-y-0.5">Reserve a table <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5"/></a><a href="#services" className="rounded-2xl border border-white/15 bg-white/[.06] px-5 py-3.5 font-semibold backdrop-blur transition hover:bg-white/10">Explore menu</a></div>
              <div className="mt-10 grid max-w-xl grid-cols-3 gap-3 border-t border-white/10 pt-6"><Metric value="4.8★" label="Guest rating"/><Metric value="< 5 min" label="Typical reply"/><Metric value="7 days" label="Open weekly"/></div>
            </div>

            <div className="relative mx-auto w-full max-w-xl">
              <div className="absolute -inset-5 rounded-[2.4rem] bg-gradient-to-br from-blue-500/20 via-transparent to-cyan-300/10 blur-xl"/>
              <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[.06] p-2.5 shadow-[0_30px_90px_rgba(0,0,0,.45)] backdrop-blur-xl">
                <img src="https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1400&q=90" alt="Elegant café interior" className="aspect-[4/4.45] w-full rounded-[1.5rem] object-cover"/>
                <div className="absolute inset-x-6 bottom-6 rounded-2xl border border-white/15 bg-[#07111e]/80 p-4 backdrop-blur-2xl"><div className="flex items-center justify-between gap-4"><div><p className="text-xs text-slate-400">Today’s favourite</p><p className="mt-1 font-semibold">Bengali Breakfast Platter</p><div className="mt-2 flex items-center gap-1 text-xs text-amber-300"><Star className="h-3.5 w-3.5 fill-current"/> 4.9 · customer favourite</div></div><div className="rounded-xl bg-white px-3 py-2 text-sm font-black text-slate-950">₹199</div></div></div>
              </div>
              <div className="absolute -left-4 top-7 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 shadow-2xl backdrop-blur-xl"><div className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-emerald-300"/><span>Trusted locally</span></div></div>
            </div>
          </div>
        </section>

        <section id="experience" className="border-b border-slate-200/70 bg-white py-6"><div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-5 text-sm text-slate-500 sm:grid-cols-4 lg:px-8"><Trust icon={Zap} text="Fast confirmation"/><Trust icon={Wifi} text="WhatsApp first"/><Trust icon={ShieldCheck} text="Secure requests"/><Trust icon={Users} text="Local friendly"/></div></section>

        <section id="services" className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
          <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end"><div className="max-w-2xl"><Eyebrow>Curated experience</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.04em] sm:text-5xl">Simple choices.<br/>Beautifully presented.</h2></div><p className="max-w-md leading-7 text-slate-500">Designed so guests understand what you offer instantly and know exactly what to do next.</p></div>
          <div className="grid gap-5 md:grid-cols-3">{services.map(({icon:Icon,title,text,price},i)=><article key={title} className="group overflow-hidden rounded-[1.7rem] border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,.04)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_20px_60px_rgba(15,23,42,.1)]"><div className="mb-10 flex items-start justify-between"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-950 text-white"><Icon className="h-5 w-5"/></div><span className="text-sm font-medium text-slate-300">0{i+1}</span></div><h3 className="text-xl font-semibold tracking-tight">{title}</h3><p className="mt-2 min-h-20 leading-6 text-slate-500">{text}</p><div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4"><span className="text-sm font-semibold text-blue-600">{price}</span><ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-blue-600"/></div></article>)}</div>
        </section>

        <section className="overflow-hidden bg-slate-950 py-20 text-white lg:py-24"><div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-2 lg:px-8"><div className="relative overflow-hidden rounded-[2rem]"><img src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=90" className="h-full min-h-[420px] w-full object-cover" alt="Restaurant dining space"/><div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 to-transparent"/><div className="absolute bottom-6 left-6 right-6"><div className="inline-flex rounded-xl bg-white px-3 py-2 text-sm font-bold text-slate-950">Premium local hospitality</div></div></div><div className="flex flex-col justify-center"><Eyebrow dark>Why guests stay</Eyebrow><h2 className="mt-4 text-4xl font-semibold tracking-[-.04em] sm:text-5xl">The details make it feel effortless.</h2><div className="mt-8 space-y-4"><Feature title="Clear before they visit" text="Menu, pricing, location and opening hours are easy to understand."/><Feature title="One-tap conversation" text="Guests can move naturally from browsing to WhatsApp without friction."/><Feature title="No lost enquiries" text="Every booking and enquiry can appear in the business dashboard."/></div></div></div></section>

        <section id="booking" className="bg-white py-20 lg:py-28"><div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[.82fr_1.18fr] lg:px-8"><div className="lg:sticky lg:top-28 lg:self-start"><Eyebrow>Reserve</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.04em] sm:text-5xl">Your table,<br/>in under a minute.</h2><p className="mt-5 max-w-md leading-7 text-slate-500">No phone-call friction. Pick the service, date and time, then send one clean request.</p><div className="mt-8 space-y-4"><MiniFeature icon={CalendarDays} text="Choose your date and time"/><MiniFeature icon={ShieldCheck} text="Request stored securely"/><MiniFeature icon={Clock3} text="Quick follow-up workflow"/></div></div>
          <form onSubmit={submitBooking} className="rounded-[2rem] border border-slate-200 bg-[#f8fafc] p-5 shadow-[0_20px_60px_rgba(15,23,42,.06)] sm:p-8"><div className="mb-7 flex items-center justify-between"><div><p className="font-semibold">Booking details</p><p className="mt-1 text-sm text-slate-500">Usually takes less than 60 seconds</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">Secure</span></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><input value={booking.name} onChange={e=>setBooking({...booking,name:e.target.value})} required className="input" placeholder="Your name"/></Field><Field label="Phone"><input value={booking.phone} onChange={e=>setBooking({...booking,phone:e.target.value})} required className="input" placeholder="+91…"/></Field><Field label="Service"><select value={booking.service} onChange={e=>setBooking({...booking,service:e.target.value})} className="input">{services.map(s=><option key={s.title}>{s.title}</option>)}</select></Field><Field label="Date"><input type="date" value={booking.date} onChange={e=>setBooking({...booking,date:e.target.value})} required className="input"/></Field><Field label="Time"><input type="time" value={booking.time} onChange={e=>setBooking({...booking,time:e.target.value})} required className="input"/></Field><div className="flex items-end"><button className="group h-12 w-full rounded-xl bg-slate-950 px-5 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-slate-800">Request booking <ArrowRight className="ml-1 inline h-4 w-4 transition group-hover:translate-x-0.5"/></button></div></div>{bookingState&&<p className="mt-4 text-sm text-slate-500">{bookingState}</p>}</form></div></section>

        <section id="reviews" className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28"><div className="mb-12 max-w-2xl"><Eyebrow>Guest stories</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.04em] sm:text-5xl">Trust grows from experience.</h2></div><div className="grid gap-5 md:grid-cols-3">{reviews.map(([initials,name,text])=><article key={name} className="rounded-[1.7rem] border border-slate-200 bg-white p-6 shadow-sm"><div className="flex gap-1 text-amber-400">{[0,1,2,3,4].map(i=><Star key={i} className="h-4 w-4 fill-current"/>)}</div><p className="mt-5 leading-7 text-slate-600">“{text}”</p><div className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-5"><div className="grid h-10 w-10 place-items-center rounded-full bg-slate-950 text-xs font-bold text-white">{initials}</div><div><p className="text-sm font-semibold">{name}</p><p className="text-xs text-slate-400">Local guest</p></div></div></article>)}</div></section>

        <section id="contact" className="mx-auto max-w-7xl px-5 pb-24 lg:px-8"><div className="overflow-hidden rounded-[2.2rem] bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-white shadow-[0_30px_90px_rgba(37,99,235,.25)]"><div className="grid lg:grid-cols-2"><div className="p-7 sm:p-10 lg:p-12"><Eyebrow dark>Need something else?</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.04em]">Tell us what you need.</h2><p className="mt-4 max-w-md leading-7 text-blue-100">Send one simple enquiry. We’ll keep it organised so the team can respond quickly.</p><div className="mt-8 space-y-3 text-sm text-blue-50"><p className="flex items-center gap-3"><Phone className="h-4 w-4"/> +91 90000 00000</p><p className="flex items-center gap-3"><MapPin className="h-4 w-4"/> Hooghly, West Bengal</p></div></div><form onSubmit={submitLead} className="bg-white p-7 text-slate-950 sm:p-10 lg:p-12"><Field label="Your name"><input value={leadName} onChange={e=>setLeadName(e.target.value)} className="input" required placeholder="Name"/></Field><div className="mt-4"><Field label="What do you need?"><textarea value={leadNeed} onChange={e=>setLeadNeed(e.target.value)} className="input min-h-28 py-3" required placeholder="Tell us briefly…"/></Field></div><button className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 font-semibold text-white transition hover:bg-slate-800">Send enquiry <ArrowRight className="h-4 w-4"/></button>{leadState&&<p className="mt-3 text-sm text-slate-500">{leadState}</p>}</form></div></div></section>
      </main>

      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto grid max-w-7xl gap-6 px-5 py-10 text-sm text-slate-500 sm:grid-cols-2 lg:px-8"><div><p className="font-bold text-slate-900">Shonar Bangla Café</p><p className="mt-2">Hooghly, West Bengal</p></div><div className="sm:text-right"><p>© 2026 Shonar Bangla Café</p><p className="mt-2">Experience powered by <strong className="text-slate-900">LocalBizOS</strong></p></div></div></footer>
    </div>
  )
}

function Metric({value,label}:{value:string,label:string}){return <div><p className="text-lg font-bold sm:text-xl">{value}</p><p className="mt-1 text-xs text-slate-400">{label}</p></div>}
function Trust({icon:Icon,text}:{icon:any,text:string}){return <div className="flex items-center gap-2"><Icon className="h-4 w-4 text-blue-600"/><span>{text}</span></div>}
function Eyebrow({children,dark=false}:{children:React.ReactNode,dark?:boolean}){return <p className={`text-xs font-bold uppercase tracking-[.2em] ${dark?'text-blue-200':'text-blue-600'}`}>{children}</p>}
function Feature({title,text}:{title:string,text:string}){return <div className="rounded-2xl border border-white/10 bg-white/[.05] p-5"><div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400"/><div><p className="font-semibold">{title}</p><p className="mt-1 text-sm leading-6 text-slate-400">{text}</p></div></div></div>}
function MiniFeature({icon:Icon,text}:{icon:any,text:string}){return <div className="flex items-center gap-3 text-sm text-slate-600"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600"><Icon className="h-4 w-4"/></span>{text}</div>}
function Field({label,children}:{label:string,children:React.ReactNode}){return <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>{children}</label>}

function Dashboard(){
  const navigate=useNavigate(); const [leads,setLeads]=useState<Lead[]>([]); const [bookings,setBookings]=useState<Booking[]>([]); const [error,setError]=useState(''); const token=sessionStorage.getItem('localbiz-admin-token-v3')
  async function load(){try{const [l,b]=await Promise.all([api<Lead[]>('/api/admin/leads'),api<Booking[]>('/api/admin/bookings')]);setLeads(l);setBookings(b);setError('')}catch{setError('Session expired or server unavailable.')}}
  useEffect(()=>{if(token)load()},[])
  const won=useMemo(()=>leads.filter(l=>l.status==='WON').length,[leads]); if(!token)return <Navigate to="/admin" replace/>
  function logout(){sessionStorage.removeItem('localbiz-admin-token-v3');navigate('/admin')}
  return <div className="min-h-screen bg-[#f6f7fb] text-slate-950"><header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl"><div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-950 text-white"><LayoutDashboard className="h-4 w-4"/></span><div><p className="text-sm font-black">LocalBizOS</p><p className="text-xs text-slate-400">Business workspace</p></div></div><div className="flex gap-2"><button onClick={load} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium">Refresh</button><button onClick={logout} className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-medium text-white">Logout</button></div></div></header><main className="mx-auto max-w-7xl px-5 py-8 lg:px-8"><div className="mb-8"><Eyebrow>Dashboard</Eyebrow><h1 className="mt-2 text-3xl font-bold tracking-tight">Good to see your business moving.</h1><p className="mt-2 text-slate-500">Track incoming demand, bookings and wins in one place.</p></div>{error&&<div className="mb-5 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</div>}<div className="grid gap-4 sm:grid-cols-3"><Stat icon={Users} label="Leads" value={String(leads.length)}/><Stat icon={CalendarDays} label="Bookings" value={String(bookings.length)}/><Stat icon={TrendingUp} label="Won" value={String(won)}/></div><div className="mt-8 grid gap-6 xl:grid-cols-2"><Panel title="Latest leads">{leads.length?leads.map(l=><Row key={l.id} title={l.name} subtitle={l.need} status={l.status}/>):<Empty text="No leads yet"/>}</Panel><Panel title="Bookings">{bookings.length?bookings.map(b=><Row key={b.id} title={b.name} subtitle={`${b.service} · ${b.date} · ${b.time}`} status={b.status}/>):<Empty text="No bookings yet"/>}</Panel></div></main></div>
}
function Stat({icon:Icon,label,value}:{icon:any,label:string,value:string}){return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100"><Icon className="h-4 w-4"/></span><span className="text-3xl font-bold tracking-tight">{value}</span></div><p className="mt-5 text-sm text-slate-500">{label}</p></div>}
function Panel({title,children}:{title:string,children:React.ReactNode}){return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold">{title}</h2><div className="mt-4 space-y-3">{children}</div></section>}
function Row({title,subtitle,status}:{title:string,subtitle:string,status:string}){return <div className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 p-4"><div><p className="font-medium">{title}</p><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div><span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 shadow-sm">{status}</span></div>}
function Empty({text}:{text:string}){return <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">{text}</div>}

export default function App(){return <Routes><Route path="/" element={<Home/>}/><Route path="/admin" element={<LoginPage/>}/><Route path="/dashboard" element={<Dashboard/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>}
