import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { BOOKING_DASHBOARD } from '@/lib/booking-host';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { UserRound, Lock, Eye, EyeOff } from 'lucide-react';

export default function StaffLoginForm() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!loading && user) navigate(BOOKING_DASHBOARD, { replace: true }); }, [loading, user, navigate]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true); setError('');
    try {
      const result = await supabase.functions.invoke('booking-staff-login', { body: { username: username.trim(), password } });
      if (result.error) {
        const response = result.error.context;
        const body = response instanceof Response ? await response.json().catch(() => null) : null;
        throw new Error(body?.error || 'Unable to sign in. Please try again.');
      }
      if (!result.data?.access_token || !result.data?.refresh_token) throw new Error('Unable to sign in. Please try again.');
      const { error: sessionError } = await supabase.auth.setSession(result.data);
      if (sessionError) throw new Error('Unable to start your session. Please try again.');
      setPassword('');
      navigate(BOOKING_DASHBOARD, { replace: true });
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.'); }
    finally { setSubmitting(false); }
  };
  return <Card className="mx-auto w-full max-w-md rounded-sm shadow-sm">
    <CardHeader className="border-b bg-muted/40"><CardTitle className="text-xl">Staff sign in</CardTitle></CardHeader>
    <CardContent className="pt-6">
      <form onSubmit={submit} className="space-y-5">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="space-y-2"><Label htmlFor="staff-username">Username</Label><div className="relative">
          <UserRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input id="staff-username" autoComplete="username" autoCapitalize="none" required maxLength={80} value={username} onChange={e => setUsername(e.target.value)} className="pl-10" />
        </div></div>
        <div className="space-y-2"><Label htmlFor="staff-password">Password</Label><div className="relative">
          <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input id="staff-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={128} value={password} onChange={e => setPassword(e.target.value)} className="pl-10 pr-12" />
          <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
        </div></div>
        <Button type="submit" className="w-full" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</Button>
        <p className="text-center text-sm">
          <Link to="/forgot-password" className="text-primary hover:underline">Forgot password?</Link>
        </p>
        <p className="text-center text-xs text-muted-foreground">Use the email address on your staff account to set a new password.</p>
      </form>
    </CardContent>
  </Card>;
}