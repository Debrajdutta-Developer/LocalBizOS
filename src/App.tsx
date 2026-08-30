import { FormEvent, useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, Coffee, LayoutDashboard, MapPin, MessageCircle, Phone, ShieldCheck, Sparkles, Star, Users } from 'lucide-react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { LoginPage } from '@/components/ui/sign-in-page'

type Lead = { id: string; name: string; need: string; status: string; createdAt: string }
type Booking = { id: string; name: string; phone: string; service: string; date: string; time: string; status: string; createdAt: string }

const services = [
  { icon: Coffee, title: 'Signature Breakfast', text: 'Fresh local flavours, plated beautifully and served fast.', price: 'From ₹149' },
  { icon: Sparkles, title: 'Celebration Table', text: 'Reserved seating, custom setup and a smooth guest experience.', price: 'From ₹699' },
  { icon: MessageCircle, title: 'Quick Order', text: 'Send your order on WhatsApp and get a fast confirmation.', price: 'Instant reply' },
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
  const [leadName, setLeadName] = useState('')
  const [leadNeed, setLeadNeed] = useState('')
  const [leadState, setLeadState] = useState('')
  const [booking, setBooking] = useState({ name: '', phone: '', service: 'Signature Breakfast', date: '', time: '' })
  const [bookingState, setBookingState] = useState('')

  async function submitLead(e: FormEvent) {
    e.preventDefault(); setLeadState('Saving…')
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
    <div className="min-h-screen bg-[#f8fafc] text-slate-950">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
          <a href="#top" className="text-lg font-black tracking-tight">Shonar Bangla <span className="text-blue-600">Café</span></a>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"><a href="#services" className="hover:text-slate-950">Services</a><a href="#booking" className="hover:text-slate-950">Booking</a><a href="#contact" className="hover:text-slate-950">Contact</a></nav>
          <div className="flex items-center gap-2"><button onClick={() => navigate('/admin')} className="hidden rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 sm:block">Admin</button><a href="https://wa.me/919000000000" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-slate-800"><MessageCircle className="h-4 w-4" /> WhatsApp</a></div>
        </div>
      </header>

      <main id="top">
        <section className="relative overflow-hidden bg-slate-950 text-white">
          <div className="absolute inset-0 bg-grid opacity-50" />
          <div className="absolute -right-32 top-20 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-20 lg:grid-cols-[1.08fr_.92fr] lg:px-8 lg:py-28">
            <div className="flex flex-col justify-center">
              <div className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 backdrop-blur"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Open today · 8 AM–10 PM</div>
              <h1 className="max-w-3xl text-5xl font-semibold leading-[1.02] tracking-[-0.04em] sm:text-6xl lg:text-7xl">Local flavour.<br/><span className="text-blue-400">Modern experience.</span></h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">Discover our favourites, reserve a table and reach us instantly—without waiting on calls or confusing forms.</p>
              <div className="mt-8 flex flex-wrap gap-3"><a href="#booking" className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 font-semibold text-slate-950 transition hover:-translate-y-0.5">Book a table <ArrowRight className="h-4 w-4" /></a><a href="#services" className="rounded-2xl border border-white/15 bg-white/5 px-5 py-3 font-semibold text-white backdrop-blur hover:bg-white/10">Explore menu</a></div>
              <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-300"><span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Fast confirmation</span><span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Bengali friendly</span><span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> WhatsApp first</span></div>
            </div>

            <div className="relative mx-auto w-full max-w-xl">
              <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/5 p-3 shadow-2xl shadow-blue-950/40 backdrop-blur-xl">
                <img src="https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1200&q=85" alt="Warm café interior" className="aspect-[4/4.2] w-full rounded-[1.45rem] object-cover" />
                <div className="absolute bottom-7 left-7 right-7 rounded-2xl border border-white/15 bg-slate-950/75 p-4 backdrop-blur-xl"><div className="flex items-center justify-between gap-4"><div><p className="text-xs text-slate-400">Today’s favourite</p><p className="mt-1 font-semibold">Bengali Breakfast Platter</p></div><div className="rounded-xl bg-white px-3 py-2 text-sm font-bold text-slate-950">₹199</div></div></div>
              </div>
              <div className="absolute -left-4 top-8 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-sm shadow-xl backdrop-blur-xl"><div className="flex items-center gap-2"><Star className="h-4 w-4 fill-amber-300 text-amber-300" /><strong>4.8</strong><span className="text-slate-300">guest rating</span></div></div>
            </div>
          </div>
        </section>

        <section id="services" className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
          <div className="mb-10 max-w-2xl"><p className="mb-3 text-sm font-semibold uppercase tracking-[.18em] text-blue-600">Made simple</p><h2 className="text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Everything a guest needs, without the friction.</h2></div>
          <div className="grid gap-5 md:grid-cols-3">{services.map(({ icon: Icon, title, text, price }) => <article key={title} className="group rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/60"><div className="mb-10 grid h-12 w-12 place-items-center rounded-2xl bg-slate-950 text-white"><Icon className="h-5 w-5" /></div><h3 className="text-xl font-semibold">{title}</h3><p className="mt-2 leading-6 text-slate-500">{text}</p><div className="mt-6 border-t border-slate-100 pt-4 text-sm font-semibold text-blue-600">{price}</div></article>)}</div>
        </section>

        <section id="booking" className="bg-white py-20 lg:py-28">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[.8fr_1.2fr] lg:px-8">
            <div><p className="mb-3 text-sm font-semibold uppercase tracking-[.18em] text-blue-600">Reserve</p><h2 className="text-4xl font-semibold tracking-[-0.03em]">Your table, in under a minute.</h2><p className="mt-4 max-w-md leading-7 text-slate-500">Send the request once. The business receives it in the LocalBizOS dashboard and can follow up quickly.</p><div className="mt-8 space-y-4 text-sm text-slate-600"><div className="flex items-center gap-3"><CalendarDays className="h-5 w-5 text-blue-600" /> Pick your date and time</div><div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-blue-600" /> Request saved securely</div><div className="flex items-center gap-3"><Clock3 className="h-5 w-5 text-blue-600" /> Quick confirmation workflow</div></div></div>
            <form onSubmit={submitBooking} className="grid gap-4 rounded-3xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-2 sm:p-7">
              <Field label="Name"><input value={booking.name} onChange={e=>setBooking({...booking,name:e.target.value})} required className="input" placeholder="Your name" /></Field>
              <Field label="Phone"><input value={booking.phone} onChange={e=>setBooking({...booking,phone:e.target.value})} required className="input" placeholder="+91…" /></Field>
              <Field label="Service"><select value={booking.service} onChange={e=>setBooking({...booking,service:e.target.value})} className="input">{services.map(s=><option key={s.title}>{s.title}</option>)}</select></Field>
              <Field label="Date"><input type="date" value={booking.date} onChange={e=>setBooking({...booking,date:e.target.value})} required className="input" /></Field>
              <Field label="Time"><input type="time" value={booking.time} onChange={e=>setBooking({...booking,time:e.target.value})} required className="input" /></Field>
              <div className="flex items-end"><button className="h-12 w-full rounded-xl bg-slate-950 px-5 font-semibold text-white hover:bg-slate-800">Request booking</button></div>
              {bookingState && <p className="text-sm text-slate-500 sm:col-span-2">{bookingState}</p>}
            </form>
          </div>
        </section>

        <section id="contact" className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
          <div className="overflow-hidden rounded-[2rem] bg-blue-600 text-white shadow-glow"><div className="grid lg:grid-cols-2"><div className="p-7 sm:p-10 lg:p-12"><p className="text-sm font-semibold uppercase tracking-[.18em] text-blue-100">Need something else?</p><h2 className="mt-3 text-4xl font-semibold tracking-[-0.03em]">Tell us what you’re looking for.</h2><p className="mt-4 max-w-md leading-7 text-blue-100">We’ll save your enquiry so the team can respond without losing track of it.</p><div className="mt-8 space-y-3 text-sm text-blue-50"><p className="flex items-center gap-3"><Phone className="h-4 w-4" /> +91 90000 00000</p><p className="flex items-center gap-3"><MapPin className="h-4 w-4" /> Hooghly, West Bengal</p></div></div><form onSubmit={submitLead} className="bg-white p-7 text-slate-950 sm:p-10 lg:p-12"><Field label="Your name"><input value={leadName} onChange={e=>setLeadName(e.target.value)} className="input" required placeholder="Name" /></Field><div className="mt-4"><Field label="What do you need?"><textarea value={leadNeed} onChange={e=>setLeadNeed(e.target.value)} className="input min-h-28 py-3" required placeholder="Tell us briefly…" /></Field></div><button className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 font-semibold text-white hover:bg-slate-800">Send enquiry <ArrowRight className="h-4 w-4" /></button>{leadState && <p className="mt-3 text-sm text-slate-500">{leadState}</p>}</form></div></div>
        </section>
      </main>
      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between lg:px-8"><p>© 2026 Shonar Bangla Café</p><p>Experience powered by <strong className="text-slate-800">LocalBizOS</strong></p></div></footer>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>{children}</label> }

function Dashboard() {
  const navigate = useNavigate()
  const [leads, setLeads] = useState<Lead[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [error, setError] = useState('')
  const token = sessionStorage.getItem('localbiz-admin-token-v3')

  async function load() {
    try {
      const [l, b] = await Promise.all([api<Lead[]>('/api/admin/leads'), api<Booking[]>('/api/admin/bookings')]); setLeads(l); setBookings(b); setError('')
    } catch (e) { setError('Session expired or server unavailable.') }
  }
  useEffect(() => { if (token) load() }, [])
  const won = useMemo(() => leads.filter(l=>l.status==='WON').length, [leads])
  if (!token) return <Navigate to="/admin" replace />
  function logout(){ sessionStorage.removeItem('localbiz-admin-token-v3'); navigate('/admin') }

  return <div className="min-h-screen bg-slate-100">
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8"><div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-slate-950 text-white"><LayoutDashboard className="h-4 w-4" /></div><div><p className="font-bold">LocalBizOS</p><p className="text-xs text-slate-400">Business workspace</p></div></div><div className="flex gap-2"><button onClick={load} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">Refresh</button><button onClick={logout} className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-medium text-white">Log out</button></div></div></header>
    <main className="mx-auto max-w-7xl px-5 py-8 lg:px-8"><div className="mb-8"><p className="text-sm font-medium text-blue-600">Overview</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Good morning, admin.</h1><p className="mt-2 text-slate-500">Here’s what’s happening with your customers.</p></div>{error && <div className="mb-5 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Metric icon={Users} label="Total leads" value={leads.length}/><Metric icon={CalendarDays} label="Bookings" value={bookings.length}/><Metric icon={CheckCircle2} label="Won leads" value={won}/><Metric icon={Clock3} label="Pending" value={bookings.filter(b=>b.status==='PENDING').length}/></div>
      <div className="mt-8 grid gap-6 xl:grid-cols-2"><DataCard title="Recent leads">{leads.length ? leads.slice(0,8).map(l=><div key={l.id} className="flex items-start justify-between gap-4 border-b border-slate-100 py-4 last:border-0"><div><p className="font-medium">{l.name}</p><p className="mt-1 line-clamp-1 text-sm text-slate-500">{l.need}</p></div><Badge text={l.status}/></div>) : <Empty text="No leads yet"/>}</DataCard><DataCard title="Recent bookings">{bookings.length ? bookings.slice(0,8).map(b=><div key={b.id} className="flex items-start justify-between gap-4 border-b border-slate-100 py-4 last:border-0"><div><p className="font-medium">{b.name} · {b.service}</p><p className="mt-1 text-sm text-slate-500">{b.date} at {b.time}</p></div><Badge text={b.status}/></div>) : <Empty text="No bookings yet"/>}</DataCard></div>
    </main>
  </div>
}

function Metric({icon:Icon,label,value}:{icon:any;label:string;value:number}) { return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700"><Icon className="h-5 w-5" /></div><span className="text-3xl font-bold tracking-tight">{value}</span></div><p className="mt-5 text-sm font-medium text-slate-500">{label}</p></div> }
function DataCard({title,children}:{title:string;children:React.ReactNode}) { return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">{title}</h2><span className="text-xs text-slate-400">Live</span></div>{children}</section> }
function Badge({text}:{text:string}) { return <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{text}</span> }
function Empty({text}:{text:string}) { return <div className="py-10 text-center text-sm text-slate-400">{text}</div> }

export default function App() {
  return <Routes><Route path="/" element={<Home/>}/><Route path="/admin" element={<LoginPage/>}/><Route path="/dashboard" element={<Dashboard/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>
}
