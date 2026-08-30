import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowRight, BadgePercent, BarChart3, Bell, CalendarDays, Check,
  CheckCircle2, ChevronDown, ChevronRight, Clock3, Coffee, Copy, ExternalLink,
  Eye, Globe2, LayoutDashboard, LogOut, MapPin, Menu, MessageCircle, MoreHorizontal,
  PanelLeftClose, Phone, RefreshCw, Search, Settings, ShieldCheck, Sparkles, Star,
  Store, TrendingUp, UserRound, Users, UtensilsCrossed, WalletCards, X, Zap
} from 'lucide-react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { LoginPage } from '@/components/ui/sign-in-page'

type Lead = { id: string; name: string; need: string; status: string; createdAt: string }
type Booking = { id: string; name: string; phone: string; service: string; date: string; time: string; status: string; createdAt: string }
type DashboardView = 'overview' | 'leads' | 'bookings' | 'customers' | 'offers' | 'website' | 'analytics' | 'settings'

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
  const [productOpen, setProductOpen] = useState(false)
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
    <div className="min-h-screen bg-[#f6f6f3] text-[#101114] selection:bg-blue-200">
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="mx-auto flex h-[68px] max-w-[1180px] items-center justify-between rounded-[22px] border border-white/80 bg-white/78 px-4 shadow-[0_18px_60px_rgba(15,23,42,.10)] backdrop-blur-2xl sm:px-5">
          <a href="#top" className="flex items-center gap-2.5 font-black tracking-tight">
            <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-black text-white shadow-lg shadow-black/20"><Sparkles className="h-4 w-4"/></span>
            <span>Shonar Bangla <span className="text-blue-600">Café</span></span>
          </a>

          <nav className="hidden items-center gap-1 text-sm font-medium text-slate-600 md:flex">
            <div className="relative">
              <button onClick={() => setProductOpen(v=>!v)} className="inline-flex items-center gap-1 rounded-xl px-3 py-2 transition hover:bg-slate-100 hover:text-slate-950">Explore <ChevronDown className="h-3.5 w-3.5"/></button>
              {productOpen && <div className="absolute left-0 top-12 w-[360px] rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_24px_80px_rgba(15,23,42,.15)]"><a href="#services" className="flex gap-3 rounded-xl p-3 hover:bg-slate-50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-950 text-white"><UtensilsCrossed className="h-4 w-4"/></span><span><b className="block text-slate-900">Menu & services</b><small className="mt-1 block leading-5 text-slate-500">Premium catalogue, clear pricing and instant actions.</small></span></a><a href="#booking" className="mt-1 flex gap-3 rounded-xl p-3 hover:bg-slate-50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white"><CalendarDays className="h-4 w-4"/></span><span><b className="block text-slate-900">Smart booking</b><small className="mt-1 block leading-5 text-slate-500">Capture requests without phone-call friction.</small></span></a></div>}
            </div>
            <a href="#experience" className="rounded-xl px-3 py-2 transition hover:bg-slate-100 hover:text-slate-950">Experience</a>
            <a href="#reviews" className="rounded-xl px-3 py-2 transition hover:bg-slate-100 hover:text-slate-950">Reviews</a>
            <a href="#contact" className="rounded-xl px-3 py-2 transition hover:bg-slate-100 hover:text-slate-950">Contact</a>
          </nav>

          <div className="hidden items-center gap-2 sm:flex">
            <button onClick={() => navigate('/admin')} className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950">Business login</button>
            <a href="#booking" className="inline-flex items-center gap-2 rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-slate-800">Book now <ArrowRight className="h-4 w-4"/></a>
          </div>
          <button onClick={() => setMenuOpen(v=>!v)} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 sm:hidden" aria-label="Menu">{menuOpen ? <X className="h-5 w-5"/> : <Menu className="h-5 w-5"/>}</button>
        </div>
        {menuOpen && <div className="mx-auto mt-2 max-w-[1180px] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:hidden"><div className="grid gap-1 text-sm font-medium"><a onClick={()=>setMenuOpen(false)} href="#services" className="rounded-xl px-4 py-3 hover:bg-slate-50">Menu & services</a><a onClick={()=>setMenuOpen(false)} href="#booking" className="rounded-xl px-4 py-3 hover:bg-slate-50">Booking</a><a onClick={()=>setMenuOpen(false)} href="#reviews" className="rounded-xl px-4 py-3 hover:bg-slate-50">Reviews</a><button onClick={()=>navigate('/admin')} className="rounded-xl bg-slate-950 px-4 py-3 text-left text-white">Business login</button></div></div>}
      </header>

      <main id="top">
        <section className="relative overflow-hidden px-5 pb-20 pt-32 sm:pt-36 lg:px-8 lg:pb-28">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(59,130,246,.13),transparent_30%),radial-gradient(circle_at_15%_30%,rgba(0,0,0,.05),transparent_25%)]"/>
          <div className="relative mx-auto grid max-w-[1180px] items-center gap-14 lg:grid-cols-[1.02fr_.98fr]">
            <div>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur"><span className="h-2 w-2 rounded-full bg-emerald-500"/> Open today · 8:00 AM – 10:00 PM</div>
              <h1 className="max-w-4xl text-[3.4rem] font-semibold leading-[.94] tracking-[-.065em] text-[#101114] sm:text-6xl lg:text-[5.35rem]">Local flavour.<br/><span className="text-slate-400">World-class feel.</span></h1>
              <p className="mt-7 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">A premium digital experience for discovering favourites, reserving a table and reaching the business instantly.</p>
              <div className="mt-8 flex flex-wrap gap-3"><a href="#booking" className="group inline-flex items-center gap-2 rounded-2xl bg-black px-5 py-3.5 font-semibold text-white shadow-xl shadow-black/10 transition hover:-translate-y-0.5">Reserve a table <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5"/></a><a href="#services" className="rounded-2xl border border-slate-200 bg-white px-5 py-3.5 font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50">Explore menu</a></div>
              <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-slate-200 pt-6 text-sm text-slate-500"><span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600"/> Fast confirmation</span><span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600"/> WhatsApp ready</span><span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600"/> Secure requests</span></div>
            </div>

            <div className="relative mx-auto w-full max-w-[590px] [perspective:1200px]">
              <div className="absolute -inset-8 rounded-[3rem] bg-blue-500/10 blur-3xl"/>
              <div className="group relative min-h-[520px] overflow-hidden rounded-[30px] border border-white/10 bg-[#050506] p-7 text-white shadow-[0_40px_110px_rgba(15,23,42,.28)] transition duration-700 hover:[transform:rotateX(1deg)_rotateY(-2deg)_translateY(-5px)] sm:p-9">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_36%,rgba(59,130,246,.18),transparent_24%),linear-gradient(135deg,rgba(255,255,255,.03),transparent_40%)]"/>
                <div className="relative z-10 max-w-[320px] pt-24 sm:pt-28"><p className="text-xs font-bold uppercase tracking-[.24em] text-slate-500">LocalBizOS experience</p><h2 className="mt-4 text-4xl font-semibold tracking-[-.045em] sm:text-5xl">Interactive<br/>business journey.</h2><p className="mt-5 max-w-[310px] leading-7 text-slate-400">Beautiful discovery, booking and communication built into one polished customer flow.</p></div>

                <div className="absolute -right-10 top-10 h-[430px] w-[310px] sm:right-0">
                  <div className="absolute right-8 top-10 h-40 w-40 rounded-full border border-white/10 bg-gradient-to-br from-slate-600 via-slate-950 to-black shadow-[inset_10px_10px_30px_rgba(255,255,255,.12),0_30px_50px_rgba(0,0,0,.5)]"><div className="absolute inset-[22%] rounded-full border border-blue-400/20 bg-black shadow-[0_0_35px_rgba(59,130,246,.12)]"/><div className="absolute left-[37%] top-[46%] h-1.5 w-1.5 rounded-full bg-blue-300 shadow-[0_0_12px_#60a5fa]"/><div className="absolute right-[37%] top-[46%] h-1.5 w-1.5 rounded-full bg-blue-300 shadow-[0_0_12px_#60a5fa]"/></div>
                  <div className="absolute right-[82px] top-[165px] h-[170px] w-[150px] rounded-[55%_55%_38%_38%] border border-white/10 bg-gradient-to-br from-slate-700 via-[#111318] to-black shadow-[inset_10px_10px_30px_rgba(255,255,255,.08),0_35px_60px_rgba(0,0,0,.55)]"/>
                  <div className="absolute right-[220px] top-[190px] h-36 w-16 rotate-[25deg] rounded-full border border-white/10 bg-gradient-to-b from-slate-600 to-black"/>
                  <div className="absolute right-[10px] top-[190px] h-36 w-16 -rotate-[25deg] rounded-full border border-white/10 bg-gradient-to-b from-slate-600 to-black"/>
                  <div className="absolute bottom-2 right-[110px] h-32 w-14 rounded-full border border-white/10 bg-gradient-to-b from-slate-700 to-black"/>
                  <div className="absolute bottom-2 right-[45px] h-32 w-14 rounded-full border border-white/10 bg-gradient-to-b from-slate-700 to-black"/>
                </div>

                <div className="absolute bottom-6 left-6 z-20 rounded-2xl border border-white/10 bg-white/[.07] px-4 py-3 backdrop-blur-xl"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-black"><Star className="h-4 w-4 fill-current"/></span><div><p className="text-xs text-slate-400">Guest experience</p><p className="text-sm font-semibold">4.8 / 5 rating</p></div></div></div>
              </div>
            </div>
          </div>
        </section>

        <section id="experience" className="border-y border-slate-200/70 bg-white py-7"><div className="mx-auto grid max-w-[1180px] grid-cols-2 gap-5 px-5 text-sm text-slate-500 sm:grid-cols-4 lg:px-0"><Trust icon={Zap} text="Fast confirmation"/><Trust icon={MessageCircle} text="WhatsApp first"/><Trust icon={ShieldCheck} text="Secure requests"/><Trust icon={Users} text="Local friendly"/></div></section>

        <section id="services" className="mx-auto max-w-[1180px] px-5 py-20 lg:px-0 lg:py-28">
          <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end"><div className="max-w-2xl"><Eyebrow>Curated experience</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.05em] sm:text-5xl">Everything guests need.<br/><span className="text-slate-400">Nothing they don’t.</span></h2></div><p className="max-w-md leading-7 text-slate-500">A premium storefront that makes the next action obvious—browse, book, enquire or message.</p></div>
          <div className="grid gap-5 md:grid-cols-3">{services.map(({icon:Icon,title,text,price},i)=><article key={title} className="group overflow-hidden rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,.04)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_70px_rgba(15,23,42,.10)]"><div className="mb-10 flex items-start justify-between"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-black text-white"><Icon className="h-5 w-5"/></div><span className="text-sm font-medium text-slate-300">0{i+1}</span></div><h3 className="text-xl font-semibold tracking-tight">{title}</h3><p className="mt-2 min-h-20 leading-6 text-slate-500">{text}</p><div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4"><span className="text-sm font-semibold text-blue-600">{price}</span><ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-blue-600"/></div></article>)}</div>
        </section>

        <section className="mx-auto max-w-[1180px] px-5 pb-24 lg:px-0"><div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]"><div className="relative min-h-[520px] overflow-hidden rounded-[32px] bg-black text-white"><img src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=90" className="absolute inset-0 h-full w-full object-cover opacity-60" alt="Dining space"/><div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent"/><div className="absolute bottom-0 p-8 sm:p-10"><Eyebrow dark>Designed to convert</Eyebrow><h2 className="mt-3 max-w-xl text-4xl font-semibold tracking-[-.05em] sm:text-5xl">From first impression to confirmed booking.</h2><p className="mt-4 max-w-xl leading-7 text-slate-300">Clear information, premium visuals and direct actions remove the friction that makes customers leave.</p></div></div><div className="grid gap-5"><FeatureCard icon={MessageCircle} title="One-tap conversation" text="Move naturally from browsing to WhatsApp without hunting for contact details."/><FeatureCard icon={CalendarDays} title="Booking that feels easy" text="Simple inputs, clear feedback and a request that lands in the business dashboard."/><FeatureCard icon={LayoutDashboard} title="Owner control center" text="Leads, bookings, customers, offers and website tools in one premium workspace."/></div></div></section>

        <section id="booking" className="bg-white py-20 lg:py-28"><div className="mx-auto grid max-w-[1180px] gap-12 px-5 lg:grid-cols-[.82fr_1.18fr] lg:px-0"><div className="lg:sticky lg:top-28 lg:self-start"><Eyebrow>Reserve</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.05em] sm:text-5xl">Your table,<br/><span className="text-slate-400">in under a minute.</span></h2><p className="mt-5 max-w-md leading-7 text-slate-500">No phone-call friction. Pick the service, date and time, then send one clean request.</p><div className="mt-8 space-y-4"><MiniFeature icon={CalendarDays} text="Choose your date and time"/><MiniFeature icon={ShieldCheck} text="Request stored securely"/><MiniFeature icon={Clock3} text="Quick follow-up workflow"/></div></div>
          <form onSubmit={submitBooking} className="rounded-[30px] border border-slate-200 bg-[#f8fafc] p-5 shadow-[0_24px_70px_rgba(15,23,42,.07)] sm:p-8"><div className="mb-7 flex items-center justify-between"><div><p className="font-semibold">Booking details</p><p className="mt-1 text-sm text-slate-500">Usually takes less than 60 seconds</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">Secure</span></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><input value={booking.name} onChange={e=>setBooking({...booking,name:e.target.value})} required className="input" placeholder="Your name"/></Field><Field label="Phone"><input value={booking.phone} onChange={e=>setBooking({...booking,phone:e.target.value})} required className="input" placeholder="+91…"/></Field><Field label="Service"><select value={booking.service} onChange={e=>setBooking({...booking,service:e.target.value})} className="input">{services.map(s=><option key={s.title}>{s.title}</option>)}</select></Field><Field label="Date"><input type="date" value={booking.date} onChange={e=>setBooking({...booking,date:e.target.value})} required className="input"/></Field><Field label="Time"><input type="time" value={booking.time} onChange={e=>setBooking({...booking,time:e.target.value})} required className="input"/></Field><div className="flex items-end"><button className="group h-12 w-full rounded-xl bg-black px-5 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-slate-800">Request booking <ArrowRight className="ml-1 inline h-4 w-4 transition group-hover:translate-x-0.5"/></button></div></div>{bookingState&&<p className="mt-4 text-sm text-slate-500">{bookingState}</p>}</form></div></section>

        <section id="reviews" className="mx-auto max-w-[1180px] px-5 py-20 lg:px-0 lg:py-28"><div className="mb-12 max-w-2xl"><Eyebrow>Guest stories</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.05em] sm:text-5xl">Trust grows from experience.</h2></div><div className="grid gap-5 md:grid-cols-3">{reviews.map(([initials,name,text])=><article key={name} className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm"><div className="flex gap-1 text-amber-400">{[0,1,2,3,4].map(i=><Star key={i} className="h-4 w-4 fill-current"/>)}</div><p className="mt-5 leading-7 text-slate-600">“{text}”</p><div className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-5"><div className="grid h-10 w-10 place-items-center rounded-full bg-black text-xs font-bold text-white">{initials}</div><div><p className="text-sm font-semibold">{name}</p><p className="text-xs text-slate-400">Local guest</p></div></div></article>)}</div></section>

        <section id="contact" className="mx-auto max-w-[1180px] px-5 pb-24 lg:px-0"><div className="overflow-hidden rounded-[34px] bg-black text-white shadow-[0_34px_100px_rgba(0,0,0,.18)]"><div className="grid lg:grid-cols-2"><div className="relative overflow-hidden p-7 sm:p-10 lg:p-12"><div className="absolute -right-24 -top-20 h-72 w-72 rounded-full bg-blue-600/25 blur-3xl"/><div className="relative"><Eyebrow dark>Need something else?</Eyebrow><h2 className="mt-3 text-4xl font-semibold tracking-[-.05em]">Tell us what you need.</h2><p className="mt-4 max-w-md leading-7 text-slate-400">Send one simple enquiry. We’ll keep it organised so the team can respond quickly.</p><div className="mt-8 space-y-3 text-sm text-slate-300"><p className="flex items-center gap-3"><Phone className="h-4 w-4"/> +91 90000 00000</p><p className="flex items-center gap-3"><MapPin className="h-4 w-4"/> Hooghly, West Bengal</p></div></div></div><form onSubmit={submitLead} className="bg-white p-7 text-slate-950 sm:p-10 lg:p-12"><Field label="Your name"><input value={leadName} onChange={e=>setLeadName(e.target.value)} className="input" required placeholder="Name"/></Field><div className="mt-4"><Field label="What do you need?"><textarea value={leadNeed} onChange={e=>setLeadNeed(e.target.value)} className="input min-h-28 py-3" required placeholder="Tell us briefly…"/></Field></div><button className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-black px-5 font-semibold text-white transition hover:bg-slate-800">Send enquiry <ArrowRight className="h-4 w-4"/></button>{leadState&&<p className="mt-3 text-sm text-slate-500">{leadState}</p>}</form></div></div></section>
      </main>

      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto grid max-w-[1180px] gap-6 px-5 py-10 text-sm text-slate-500 sm:grid-cols-2 lg:px-0"><div><p className="font-bold text-slate-900">Shonar Bangla Café</p><p className="mt-2">Hooghly, West Bengal</p></div><div className="sm:text-right"><p>© 2026 Shonar Bangla Café</p><p className="mt-2">Experience powered by <strong className="text-slate-900">LocalBizOS</strong></p></div></div></footer>
    </div>
  )
}

function Metric({value,label}:{value:string,label:string}){return <div><p className="text-lg font-bold sm:text-xl">{value}</p><p className="mt-1 text-xs text-slate-400">{label}</p></div>}
function Trust({icon:Icon,text}:{icon:any,text:string}){return <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700"><Icon className="h-4 w-4"/></span><span>{text}</span></div>}
function Eyebrow({children,dark=false}:{children:React.ReactNode,dark?:boolean}){return <p className={`text-xs font-bold uppercase tracking-[.2em] ${dark?'text-blue-300':'text-blue-600'}`}>{children}</p>}
function MiniFeature({icon:Icon,text}:{icon:any,text:string}){return <div className="flex items-center gap-3 text-sm text-slate-600"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600"><Icon className="h-4 w-4"/></span>{text}</div>}
function Field({label,children}:{label:string,children:React.ReactNode}){return <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>{children}</label>}
function FeatureCard({icon:Icon,title,text}:{icon:any,title:string,text:string}){return <article className="group rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl"><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-950 text-white"><Icon className="h-4 w-4"/></span><ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-slate-700"/></div><h3 className="mt-8 text-xl font-semibold tracking-tight">{title}</h3><p className="mt-2 leading-6 text-slate-500">{text}</p></article>}

const dashboardNav: {key:DashboardView; label:string; icon:any}[] = [
  {key:'overview',label:'Overview',icon:LayoutDashboard},
  {key:'leads',label:'Leads',icon:Users},
  {key:'bookings',label:'Bookings',icon:CalendarDays},
  {key:'customers',label:'Customers',icon:UserRound},
  {key:'offers',label:'Offers',icon:BadgePercent},
  {key:'website',label:'Website',icon:Globe2},
  {key:'analytics',label:'Analytics',icon:BarChart3},
  {key:'settings',label:'Settings',icon:Settings},
]

function Dashboard(){
  const navigate=useNavigate()
  const [view,setView]=useState<DashboardView>('overview')
  const [sidebarOpen,setSidebarOpen]=useState(false)
  const [leads,setLeads]=useState<Lead[]>([])
  const [bookings,setBookings]=useState<Booking[]>([])
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)
  const token=sessionStorage.getItem('localbiz-admin-token-v3')

  async function load(){
    setLoading(true)
    try{const [l,b]=await Promise.all([api<Lead[]>('/api/admin/leads'),api<Booking[]>('/api/admin/bookings')]);setLeads(l);setBookings(b);setError('')}
    catch{setError('Session expired or server unavailable.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{if(token)load()},[])

  const won=useMemo(()=>leads.filter(l=>l.status==='WON').length,[leads])
  const confirmed=useMemo(()=>bookings.filter(b=>b.status==='CONFIRMED'||b.status==='DONE').length,[bookings])
  const customers=useMemo(()=>Array.from(new Set([...leads.map(l=>l.name),...bookings.map(b=>b.name)])),[leads,bookings])
  const conversion=leads.length?Math.round((won/leads.length)*100):0
  if(!token)return <Navigate to="/admin" replace/>

  function logout(){sessionStorage.removeItem('localbiz-admin-token-v3');navigate('/admin')}
  async function updateLead(id:string,status:string){try{await api(`/api/admin/leads/${id}`,{method:'PATCH',body:JSON.stringify({status})});await load()}catch{setError('Could not update lead.')}}
  async function updateBooking(id:string,status:string){try{await api(`/api/admin/bookings/${id}`,{method:'PATCH',body:JSON.stringify({status})});await load()}catch{setError('Could not update booking.')}}

  return <div className="min-h-screen bg-[#f4f5f7] text-slate-950">
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-50 w-[270px] border-r border-white/10 bg-[#08090b] text-white transition-transform duration-300 lg:static lg:translate-x-0 ${sidebarOpen?'translate-x-0':'-translate-x-full'}`}>
        <div className="flex h-20 items-center justify-between px-5"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-[14px] bg-white text-black"><Sparkles className="h-4 w-4"/></span><div><p className="font-black tracking-tight">LocalBizOS</p><p className="text-[11px] text-slate-500">Business command center</p></div></div><button onClick={()=>setSidebarOpen(false)} className="text-slate-500 lg:hidden"><X className="h-5 w-5"/></button></div>
        <div className="mx-4 rounded-2xl border border-white/10 bg-white/[.05] p-3"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600"><Store className="h-4 w-4"/></span><div className="min-w-0"><p className="truncate text-sm font-semibold">Shonar Bangla Café</p><p className="mt-0.5 text-[11px] text-emerald-400">● Live workspace</p></div></div></div>
        <nav className="mt-5 px-3">{dashboardNav.map(({key,label,icon:Icon})=><button key={key} onClick={()=>{setView(key);setSidebarOpen(false)}} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${view===key?'bg-white text-black shadow-lg':'text-slate-400 hover:bg-white/[.06] hover:text-white'}`}><Icon className="h-4 w-4"/><span>{label}</span>{view===key&&<ChevronRight className="ml-auto h-4 w-4"/>}</button>)}</nav>
        <div className="absolute bottom-4 left-3 right-3"><button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400 transition hover:bg-red-500/10 hover:text-red-300"><LogOut className="h-4 w-4"/> Sign out</button></div>
      </aside>

      {sidebarOpen&&<button className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm lg:hidden" onClick={()=>setSidebarOpen(false)} aria-label="Close sidebar"/>}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#f4f5f7]/85 backdrop-blur-2xl"><div className="flex h-20 items-center gap-3 px-4 sm:px-6 lg:px-8"><button onClick={()=>setSidebarOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white lg:hidden"><Menu className="h-4 w-4"/></button><div><p className="text-sm font-semibold capitalize">{view}</p><p className="text-xs text-slate-500">Sunday, 30 August</p></div><div className="ml-auto flex items-center gap-2"><div className="relative hidden md:block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input className="h-10 w-52 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-slate-400" placeholder="Search workspace"/></div><button className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500"><Bell className="h-4 w-4"/></button><button onClick={load} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500" aria-label="Refresh"><RefreshCw className={`h-4 w-4 ${loading?'animate-spin':''}`}/></button></div></div></header>

        <main className="p-4 sm:p-6 lg:p-8">
          {error&&<div className="mb-5 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {view==='overview'&&<Overview leads={leads} bookings={bookings} customers={customers.length} won={won} confirmed={confirmed} conversion={conversion} onView={setView}/>} 
          {view==='leads'&&<LeadsView leads={leads} onUpdate={updateLead}/>} 
          {view==='bookings'&&<BookingsView bookings={bookings} onUpdate={updateBooking}/>} 
          {view==='customers'&&<CustomersView leads={leads} bookings={bookings}/>} 
          {view==='offers'&&<OffersView/>} 
          {view==='website'&&<WebsiteView navigate={navigate}/>} 
          {view==='analytics'&&<AnalyticsView leads={leads} bookings={bookings} conversion={conversion}/>} 
          {view==='settings'&&<SettingsView/>}
        </main>
      </div>
    </div>
  </div>
}

function Overview({leads,bookings,customers,won,confirmed,conversion,onView}:{leads:Lead[],bookings:Booking[],customers:number,won:number,confirmed:number,conversion:number,onView:(v:DashboardView)=>void}){
  return <div className="mx-auto max-w-[1500px]"><div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-semibold text-blue-600">COMMAND CENTER</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Good afternoon. Business looks active.</h1><p className="mt-2 text-slate-500">Everything important, without dashboard clutter.</p></div><button onClick={()=>onView('website')} className="inline-flex w-fit items-center gap-2 rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white">Open website tools <ArrowRight className="h-4 w-4"/></button></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><DashStat icon={Users} label="Total leads" value={String(leads.length)} note={`${won} won`} /><DashStat icon={CalendarDays} label="Bookings" value={String(bookings.length)} note={`${confirmed} confirmed/done`}/><DashStat icon={UserRound} label="Customers" value={String(customers)} note="Unique contacts"/><DashStat icon={TrendingUp} label="Lead conversion" value={`${conversion}%`} note="Won / total leads"/></div>

    <div className="mt-6 grid gap-6 2xl:grid-cols-[1.15fr_.85fr]">
      <section className="overflow-hidden rounded-[26px] bg-[#070708] text-white shadow-[0_25px_70px_rgba(0,0,0,.14)]"><div className="grid min-h-[360px] lg:grid-cols-[1fr_.9fr]"><div className="p-7 sm:p-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-slate-500">Business pulse</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.045em]">Interactive performance,<br/>without the noise.</h2><p className="mt-4 max-w-md leading-7 text-slate-400">A live snapshot of customer intent, bookings and conversions—built in the 3D editorial style you wanted.</p><div className="mt-8 grid grid-cols-3 gap-3"><MiniDark value={String(leads.length)} label="Leads"/><MiniDark value={String(bookings.length)} label="Bookings"/><MiniDark value={`${conversion}%`} label="Conversion"/></div></div><div className="relative overflow-hidden min-h-[300px]"><div className="absolute -right-10 top-8 h-60 w-60 rounded-full border border-white/10 bg-gradient-to-br from-slate-500 via-slate-950 to-black shadow-[inset_10px_10px_40px_rgba(255,255,255,.09),0_50px_80px_rgba(0,0,0,.5)]"/><div className="absolute right-16 top-36 h-48 w-40 rounded-[44%] border border-white/10 bg-gradient-to-br from-slate-700 to-black shadow-2xl"/><div className="absolute bottom-7 left-7 rounded-2xl border border-white/10 bg-white/[.07] p-4 backdrop-blur-xl"><div className="flex items-center gap-2"><Activity className="h-4 w-4 text-emerald-400"/><span className="text-sm">System healthy</span></div></div></div></div></section>
      <section className="rounded-[26px] border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-slate-400">Today</p><h2 className="mt-2 text-xl font-semibold">Action queue</h2></div><MoreHorizontal className="h-5 w-5 text-slate-400"/></div><div className="mt-5 space-y-3"><QueueItem icon={Users} title="Review new leads" text={`${leads.filter(l=>l.status==='NEW').length} waiting`} onClick={()=>onView('leads')}/><QueueItem icon={CalendarDays} title="Confirm bookings" text={`${bookings.filter(b=>b.status==='PENDING').length} pending`} onClick={()=>onView('bookings')}/><QueueItem icon={BadgePercent} title="Refresh offers" text="Keep the storefront current" onClick={()=>onView('offers')}/><QueueItem icon={Globe2} title="Check website" text="Preview customer experience" onClick={()=>onView('website')}/></div></section>
    </div>

    <div className="mt-6 grid gap-6 xl:grid-cols-2"><DataPanel title="Recent leads" action="View all" onAction={()=>onView('leads')}>{leads.slice(0,5).map(l=><SimpleRow key={l.id} title={l.name} subtitle={l.need} status={l.status}/>)}{!leads.length&&<Empty text="No leads yet"/>}</DataPanel><DataPanel title="Upcoming bookings" action="View all" onAction={()=>onView('bookings')}>{bookings.slice(0,5).map(b=><SimpleRow key={b.id} title={b.name} subtitle={`${b.service} · ${b.date} · ${b.time}`} status={b.status}/>)}{!bookings.length&&<Empty text="No bookings yet"/>}</DataPanel></div>
  </div>
}

function DashStat({icon:Icon,label,value,note}:{icon:any,label:string,value:string,note:string}){return <article className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100"><Icon className="h-4 w-4"/></span><span className="text-3xl font-semibold tracking-[-.04em]">{value}</span></div><p className="mt-5 text-sm font-semibold">{label}</p><p className="mt-1 text-xs text-slate-400">{note}</p></article>}
function MiniDark({value,label}:{value:string,label:string}){return <div className="rounded-2xl border border-white/10 bg-white/[.05] p-3"><p className="text-xl font-semibold">{value}</p><p className="mt-1 text-[11px] text-slate-500">{label}</p></div>}
function QueueItem({icon:Icon,title,text,onClick}:{icon:any,title:string,text:string,onClick:()=>void}){return <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 p-3 text-left transition hover:border-slate-200 hover:bg-slate-50"><span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100"><Icon className="h-4 w-4"/></span><span><b className="block text-sm">{title}</b><small className="text-slate-400">{text}</small></span><ChevronRight className="ml-auto h-4 w-4 text-slate-300"/></button>}
function DataPanel({title,action,onAction,children}:{title:string,action:string,onAction:()=>void,children:React.ReactNode}){return <section className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><h2 className="font-semibold">{title}</h2><button onClick={onAction} className="text-xs font-semibold text-blue-600">{action}</button></div><div className="mt-4 space-y-2">{children}</div></section>}
function SimpleRow({title,subtitle,status}:{title:string,subtitle:string,status:string}){return <div className="flex items-start justify-between gap-4 rounded-2xl bg-slate-50 p-4"><div className="min-w-0"><p className="truncate text-sm font-semibold">{title}</p><p className="mt-1 line-clamp-1 text-xs text-slate-500">{subtitle}</p></div><StatusBadge status={status}/></div>}
function StatusBadge({status}:{status:string}){const tone=status==='WON'||status==='DONE'||status==='CONFIRMED'?'bg-emerald-50 text-emerald-700':status==='LOST'||status==='CANCELLED'?'bg-red-50 text-red-700':'bg-amber-50 text-amber-700';return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${tone}`}>{status}</span>}

function LeadsView({leads,onUpdate}:{leads:Lead[],onUpdate:(id:string,status:string)=>void}){return <WorkspacePage eyebrow="CRM" title="Lead pipeline" text="Track every enquiry from first contact to win."><div className="grid gap-4 xl:grid-cols-4">{['NEW','CONTACTED','WON','LOST'].map(status=><KanbanColumn key={status} title={status} count={leads.filter(l=>l.status===status).length}>{leads.filter(l=>l.status===status).map(l=><div key={l.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between"><div><p className="font-semibold">{l.name}</p><p className="mt-2 text-sm leading-6 text-slate-500">{l.need}</p></div><MoreHorizontal className="h-4 w-4 text-slate-300"/></div><select value={l.status} onChange={e=>onUpdate(l.id,e.target.value)} className="mt-4 h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold outline-none"><option>NEW</option><option>CONTACTED</option><option>WON</option><option>LOST</option></select></div>)}</KanbanColumn>)}</div></WorkspacePage>}
function KanbanColumn({title,count,children}:{title:string,count:number,children:React.ReactNode}){return <section className="rounded-[22px] bg-slate-100/80 p-3"><div className="mb-3 flex items-center justify-between px-1"><span className="text-xs font-bold text-slate-500">{title}</span><span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold text-slate-500">{count}</span></div><div className="space-y-3">{children}</div></section>}

function BookingsView({bookings,onUpdate}:{bookings:Booking[],onUpdate:(id:string,status:string)=>void}){return <WorkspacePage eyebrow="SCHEDULE" title="Bookings" text="Confirm, complete or cancel requests from one clean queue."><div className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm"><div className="hidden grid-cols-[1.1fr_1.3fr_.8fr_.8fr_.8fr] gap-4 border-b border-slate-100 px-5 py-3 text-xs font-bold text-slate-400 md:grid"><span>Customer</span><span>Service</span><span>Date</span><span>Time</span><span>Status</span></div>{bookings.map(b=><div key={b.id} className="grid gap-3 border-b border-slate-100 px-5 py-4 last:border-0 md:grid-cols-[1.1fr_1.3fr_.8fr_.8fr_.8fr] md:items-center"><div><p className="text-sm font-semibold">{b.name}</p><p className="mt-1 text-xs text-slate-400">{b.phone}</p></div><p className="text-sm text-slate-600">{b.service}</p><p className="text-sm text-slate-600">{b.date}</p><p className="text-sm text-slate-600">{b.time}</p><select value={b.status} onChange={e=>onUpdate(b.id,e.target.value)} className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold outline-none"><option>PENDING</option><option>CONFIRMED</option><option>DONE</option><option>CANCELLED</option></select></div>)}{!bookings.length&&<Empty text="No bookings yet"/>}</div></WorkspacePage>}

function CustomersView({leads,bookings}:{leads:Lead[],bookings:Booking[]}){const rows=Array.from(new Set([...leads.map(l=>l.name),...bookings.map(b=>b.name)])).map(name=>({name,leads:leads.filter(l=>l.name===name).length,bookings:bookings.filter(b=>b.name===name).length}));return <WorkspacePage eyebrow="CUSTOMERS" title="Customer directory" text="A practical unified view derived from your leads and bookings."><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{rows.map((c,i)=><article key={c.name} className="rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-full bg-slate-950 text-sm font-bold text-white">{c.name.slice(0,2).toUpperCase()}</span><div><p className="font-semibold">{c.name}</p><p className="text-xs text-slate-400">Customer #{String(i+1).padStart(3,'0')}</p></div></div><div className="mt-5 grid grid-cols-2 gap-2"><MiniLight value={String(c.leads)} label="Enquiries"/><MiniLight value={String(c.bookings)} label="Bookings"/></div></article>)}{!rows.length&&<Empty text="Customer profiles will appear as enquiries and bookings arrive."/>}</div></WorkspacePage>}
function MiniLight({value,label}:{value:string,label:string}){return <div className="rounded-xl bg-slate-50 p-3"><p className="font-semibold">{value}</p><p className="mt-1 text-[11px] text-slate-400">{label}</p></div>}

function OffersView(){const offers=[['Weekend Special','10% off selected combos','Active'],['Breakfast Bundle','Coffee + platter from ₹199','Draft'],['Celebration Pack','Table setup + dessert','Active']];return <WorkspacePage eyebrow="GROWTH" title="Offers & promotions" text="Create clearer reasons for customers to act now."><div className="grid gap-4 lg:grid-cols-3">{offers.map(([title,text,status])=><article key={title} className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-black text-white"><BadgePercent className="h-4 w-4"/></span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${status==='Active'?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-500'}`}>{status}</span></div><h3 className="mt-7 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{text}</p><button className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-700">Manage offer <ArrowRight className="h-4 w-4"/></button></article>)}</div><p className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700">Offer editing UI is ready as a workspace surface; server-side offer persistence is the next backend module, so nothing here is pretending to be stored yet.</p></WorkspacePage>}

function WebsiteView({navigate}:{navigate:(path:string)=>void}){const [copied,setCopied]=useState(false);function copy(){navigator.clipboard?.writeText(window.location.origin);setCopied(true);setTimeout(()=>setCopied(false),1200)}return <WorkspacePage eyebrow="STOREFRONT" title="Website control" text="Preview the customer experience and keep the most important business details visible."><div className="grid gap-6 xl:grid-cols-[1.05fr_.95fr]"><section className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm"><div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4"><span className="h-2.5 w-2.5 rounded-full bg-red-300"/><span className="h-2.5 w-2.5 rounded-full bg-amber-300"/><span className="h-2.5 w-2.5 rounded-full bg-emerald-300"/><div className="ml-3 flex-1 rounded-lg bg-slate-100 px-3 py-1.5 text-center text-[11px] text-slate-400">{window.location.origin}</div></div><div className="relative min-h-[390px] overflow-hidden bg-black p-7 text-white"><div className="absolute right-0 top-0 h-72 w-72 rounded-full bg-blue-600/20 blur-3xl"/><p className="relative text-xs font-bold uppercase tracking-[.2em] text-blue-300">Live preview</p><h3 className="relative mt-4 max-w-md text-4xl font-semibold tracking-[-.05em]">Local flavour.<br/><span className="text-slate-500">World-class feel.</span></h3><p className="relative mt-4 max-w-md leading-7 text-slate-400">Your premium website, connected to real enquiries and bookings.</p><button onClick={()=>navigate('/')} className="relative mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black">Open storefront <ExternalLink className="h-4 w-4"/></button></div></section><section className="space-y-4"><ToolCard icon={Eye} title="Preview website" text="Open the public customer experience." action="Open" onClick={()=>navigate('/')}/><ToolCard icon={Copy} title="Copy website link" text="Share the live URL with customers." action={copied?'Copied':'Copy'} onClick={copy}/><ToolCard icon={MessageCircle} title="WhatsApp entry point" text="Keep messaging one tap away across the site." action="Ready"/><ToolCard icon={MapPin} title="Business information" text="Address, contact and hours are visible to customers." action="Configured"/></section></div></WorkspacePage>}
function ToolCard({icon:Icon,title,text,action,onClick}:{icon:any,title:string,text:string,action:string,onClick?:()=>void}){return <button onClick={onClick} className="flex w-full items-center gap-4 rounded-[22px] border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100"><Icon className="h-4 w-4"/></span><span className="min-w-0 flex-1"><b className="block text-sm">{title}</b><small className="mt-1 block text-slate-400">{text}</small></span><span className="text-xs font-semibold text-blue-600">{action}</span></button>}

function AnalyticsView({leads,bookings,conversion}:{leads:Lead[],bookings:Booking[],conversion:number}){const bars=[leads.length,bookings.length,leads.filter(l=>l.status==='CONTACTED').length,leads.filter(l=>l.status==='WON').length];const max=Math.max(...bars,1);return <WorkspacePage eyebrow="ANALYTICS" title="Performance" text="Simple numbers that tell the owner what needs attention."><div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]"><section className="rounded-[26px] border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Customer funnel</p><p className="mt-1 text-xs text-slate-400">Current stored activity</p></div><BarChart3 className="h-5 w-5 text-slate-400"/></div><div className="mt-8 grid h-64 grid-cols-4 items-end gap-4">{[['Leads',bars[0]],['Bookings',bars[1]],['Contacted',bars[2]],['Won',bars[3]]].map(([label,value])=><div key={String(label)} className="flex h-full flex-col justify-end"><div className="rounded-t-2xl bg-slate-950 transition-all" style={{height:`${Math.max(8,(Number(value)/max)*100)}%`}}/><p className="mt-3 text-center text-[11px] text-slate-400">{label}</p><p className="text-center text-sm font-semibold">{value}</p></div>)}</div></section><section className="rounded-[26px] bg-black p-6 text-white shadow-xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-slate-500">Conversion</p><p className="mt-5 text-6xl font-semibold tracking-[-.06em]">{conversion}%</p><p className="mt-3 leading-7 text-slate-400">Share of stored leads currently marked as won.</p><div className="mt-8 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-blue-500" style={{width:`${Math.min(100,conversion)}%`}}/></div></section></div></WorkspacePage>}

function SettingsView(){const [name,setName]=useState(()=>localStorage.getItem('lbos-name')||'Shonar Bangla Café');const [phone,setPhone]=useState(()=>localStorage.getItem('lbos-phone')||'+91 90000 00000');const [saved,setSaved]=useState(false);function save(e:FormEvent){e.preventDefault();localStorage.setItem('lbos-name',name);localStorage.setItem('lbos-phone',phone);setSaved(true);setTimeout(()=>setSaved(false),1200)}return <WorkspacePage eyebrow="WORKSPACE" title="Settings" text="Basic local workspace preferences for this browser."><form onSubmit={save} className="max-w-2xl rounded-[26px] border border-slate-200 bg-white p-6 shadow-sm"><div className="grid gap-4 sm:grid-cols-2"><Field label="Business name"><input className="input" value={name} onChange={e=>setName(e.target.value)}/></Field><Field label="Phone"><input className="input" value={phone} onChange={e=>setPhone(e.target.value)}/></Field></div><div className="mt-5 flex items-center justify-between"><p className="text-xs text-slate-400">These two preferences are stored locally in this browser; they do not yet change the server configuration.</p><button className="shrink-0 rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white">{saved?'Saved ✓':'Save'}</button></div></form></WorkspacePage>}

function WorkspacePage({eyebrow,title,text,children}:{eyebrow:string,title:string,text:string,children:React.ReactNode}){return <div className="mx-auto max-w-[1500px]"><div className="mb-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-blue-600">{eyebrow}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">{title}</h1><p className="mt-2 text-slate-500">{text}</p></div>{children}</div>}
function Empty({text}:{text:string}){return <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">{text}</div>}

export default function App(){return <Routes><Route path="/" element={<Home/>}/><Route path="/admin" element={<LoginPage/>}/><Route path="/dashboard" element={<Dashboard/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>}
