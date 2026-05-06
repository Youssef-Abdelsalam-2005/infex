'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signUp } from '@/lib/auth-client';
import { Loader2, Eye, EyeOff, Check, Lock } from 'lucide-react';

export default function SignUpPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [signupsEnabled, setSignupsEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/auth/status`)
      .then((res) => res.json())
      .then((data) => {
        setSignupsEnabled(data.signupsEnabled);
        if (!data.signupsEnabled) {
          setTimeout(() => router.push('/login'), 3000);
        }
      })
      .catch(() => setSignupsEnabled(true));
  }, [router]);

  const passwordChecks = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'Contains a number', met: /\d/.test(password) },
    { label: 'Contains uppercase', met: /[A-Z]/.test(password) },
  ];

  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);

    try {
      const { error: authError } = await signUp.email({
        name,
        email,
        password,
      });

      if (authError) {
        setError(authError.message || 'Failed to create account');
        return;
      }

      router.push('/search');
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-[4px] border px-3 py-2.5 text-sm outline-none transition-colors ' +
    'bg-white placeholder:text-[#9E9589] focus:ring-2 focus:ring-[var(--color-amber)]/30 focus:border-[var(--color-amber)]';

  if (signupsEnabled === false) {
    return (
      <div>
        <div className="mb-8 flex flex-col items-start">
          <div
            className="mb-4 flex h-10 w-10 items-center justify-center rounded-[6px]"
            style={{ background: 'var(--color-sand)', border: '1px solid var(--color-stone)' }}
          >
            <Lock className="h-5 w-5" style={{ color: '#9E9589' }} />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--color-charcoal)' }}>
            Signups Disabled
          </h2>
          <p className="mt-1 text-sm" style={{ color: '#6B6560' }}>
            An account already exists. Only one user is allowed.
          </p>
        </div>
        <div
          className="rounded-[6px] border p-6 text-center"
          style={{ background: 'var(--color-sand)', borderColor: 'var(--color-stone)' }}
        >
          <p className="mb-4 text-sm" style={{ color: '#6B6560' }}>
            Redirecting you to login...
          </p>
          <Link
            href="/login"
            className="text-sm font-medium"
            style={{ color: 'var(--color-amber)' }}
          >
            Go to login now
          </Link>
        </div>
      </div>
    );
  }

  if (signupsEnabled === null) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--color-amber)' }} />
        <p className="mt-4 text-sm" style={{ color: '#6B6560' }}>Loading...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h2 className="text-2xl font-semibold tracking-tight" style={{ color: 'var(--color-charcoal)' }}>
          Create account
        </h2>
        <p className="mt-1 text-sm" style={{ color: '#6B6560' }}>
          Get started with Infex
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            className="rounded-[4px] border px-4 py-3 text-sm"
            style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#DC2626' }}
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="name" className="block text-sm font-medium" style={{ color: 'var(--color-charcoal)' }}>
            Name
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            required
            autoComplete="name"
            className={inputClass}
            style={{ borderColor: 'var(--color-stone)', color: 'var(--color-charcoal)' }}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium" style={{ color: 'var(--color-charcoal)' }}>
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="email"
            className={inputClass}
            style={{ borderColor: 'var(--color-stone)', color: 'var(--color-charcoal)' }}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium" style={{ color: 'var(--color-charcoal)' }}>
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="new-password"
              className={inputClass + ' pr-10'}
              style={{ borderColor: 'var(--color-stone)', color: 'var(--color-charcoal)' }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 transition-colors"
              style={{ color: '#9E9589' }}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {password.length > 0 && (
            <div className="flex flex-col gap-1 pt-1">
              {passwordChecks.map((check) => (
                <div key={check.label} className="flex items-center gap-2 text-xs">
                  <div
                    className="flex h-3.5 w-3.5 items-center justify-center rounded-full transition-colors"
                    style={{
                      background: check.met ? '#D1FAE5' : 'var(--color-stone)',
                      color: check.met ? '#059669' : '#9E9589',
                    }}
                  >
                    <Check className="h-2.5 w-2.5" />
                  </div>
                  <span style={{ color: check.met ? '#059669' : '#9E9589' }}>{check.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="confirmPassword" className="block text-sm font-medium" style={{ color: 'var(--color-charcoal)' }}>
            Confirm password
          </label>
          <input
            id="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="new-password"
            className={inputClass}
            style={{
              color: 'var(--color-charcoal)',
              borderColor:
                confirmPassword.length > 0
                  ? passwordsMatch
                    ? '#6EE7B7'
                    : '#FCA5A5'
                  : 'var(--color-stone)',
            }}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 rounded-[4px] py-2.5 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: 'var(--color-amber)', color: '#fff' }}
          onMouseEnter={(e) => { if (!loading) (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-amber-deep)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-amber)'; }}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm" style={{ color: '#6B6560' }}>
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-medium transition-colors"
          style={{ color: 'var(--color-amber)' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.color = 'var(--color-amber-deep)'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.color = 'var(--color-amber)'; }}
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
