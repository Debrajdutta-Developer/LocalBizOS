'use client'

import { FormEvent, useState } from 'react'
import { ArrowLeft, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export function LoginPage() {
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error === 'invalid_credentials' ? 'Incorrect username or password.' : 'Could not sign in.')
      sessionStorage.setItem('localbiz-admin-token-v3', data.token)
      navigate('/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-slate-950 lg:grid lg:grid-cols-2">
      <section className="relative hidden min-h-screen overflow-hidden lg:block">
        <button onClick={() => navigate('/')} className="absolute left-7 top-7 z-20 grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-black/20 text-white backdrop-blur-xl transition hover:bg-white/15" aria-label="Back home">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <img src="https://i.ibb.co/dJxBbFks/brandasset.png" alt="LocalBizOS visual" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/10 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-10 text-white">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium backdrop-blur-xl"><ShieldCheck className="h-4 w-4" /> Secure business workspace</div>
          <h2 className="max-w-xl text-4xl font-semibold tracking-tight">Run leads, bookings and customer follow-ups from one calm workspace.</h2>
        </div>
      </section>

      <section className="flex min-h-screen items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-md">
          <button onClick={() => navigate('/')} className="mb-10 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900 lg:hidden"><ArrowLeft className="h-4 w-4" /> Back</button>
          <div className="mb-9">
            <div className="mb-6 inline-flex h-11 items-center rounded-xl bg-slate-950 px-3.5 text-sm font-bold tracking-tight text-white">LocalBiz<span className="text-blue-400">OS</span></div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950">Welcome back</h1>
            <p className="mt-2 text-slate-500">Sign in to your secure business dashboard.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">Username</span><input value={username} onChange={(e) => setUsername(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10" placeholder="admin" autoComplete="username" required /></label>
            <label className="block"><span className="mb-2 block text-sm font-medium text-slate-700">Password</span><div className="relative"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 pr-12 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10" placeholder="Password" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Toggle password visibility">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div></label>
            {error && <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            <button disabled={loading} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 font-medium text-white shadow-lg shadow-slate-950/10 transition hover:bg-slate-800 disabled:opacity-60">{loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <p className="mt-7 text-center text-xs leading-5 text-slate-400">Protected admin access. Credentials are verified by the LocalBizOS server.</p>
        </div>
      </section>
    </div>
  )
}
