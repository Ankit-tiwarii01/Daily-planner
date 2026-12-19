import { useState } from 'react';
import { Eye, EyeOff, NotebookPen } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';

export default function AuthPage() {
  const { register, login, authError, authLoading } = usePlanner();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setValidationError('');
    if (mode === 'register') {
      if (!name.trim()) return setValidationError('Enter your name.');
      if (password !== confirmPassword) return setValidationError('Passwords do not match.');
      try { await register({ name, email, password }); } catch { /* The provider displays the request error. */ }
    } else {
      try { await login({ email, password }); } catch { /* The provider displays the request error. */ }
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-10">
      <section className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-ink text-card"><NotebookPen size={21} /></div>
          <div><h1 className="text-xl font-semibold">Daily Planner</h1><p className="text-sm text-muted">Your plans, saved to your account</p></div>
        </div>
        <h2 className="text-2xl font-semibold">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
        <p className="mt-1 text-sm text-muted">{mode === 'login' ? 'Sign in to open your planner.' : 'Your planner history will be private to your account.'}</p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          {mode === 'register' && <label className="block text-sm font-medium">Full name<input className="field mt-1 block w-full" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required /></label>}
          <label className="block text-sm font-medium">Email address<input className="field mt-1 block w-full" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
          <label className="block text-sm font-medium">Password
            <span className="relative mt-1 block">
              <input className="field block w-full pr-11" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} maxLength={256} required />
              <button type="button" className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </span>
          </label>
          {mode === 'register' && <label className="block text-sm font-medium">Confirm password<input className="field mt-1 block w-full" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={10} maxLength={256} required /></label>}
          {(validationError || authError) && <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{validationError || authError}</p>}
          <button className="btn btn-primary w-full justify-center" type="submit" disabled={authLoading}>{authLoading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        </form>
        <p className="mt-5 text-center text-sm text-muted">
          {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setValidationError(''); }} className="font-medium text-ink underline underline-offset-4">{mode === 'login' ? 'Create account' : 'Log in'}</button>
        </p>
      </section>
    </main>
  );
}
