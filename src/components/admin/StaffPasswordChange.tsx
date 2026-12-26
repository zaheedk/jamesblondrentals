import { useState, type FormEvent } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { changeOwnPassword } from '@/lib/staff-password-change';

export default function StaffPasswordChange({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const clear = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
  };
  const close = () => {
    if (busy) return;
    clear();
    onOpenChange(false);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await changeOwnPassword(currentPassword, newPassword, confirmPassword, attributes => supabase.auth.updateUser(attributes));
      clear();
      onOpenChange(false);
      toast.success('Password changed');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to change your password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <Dialog open={open} onOpenChange={next => { if (next) onOpenChange(true); else close(); }}>
    <DialogContent className="management-theme max-w-md">
      <DialogHeader>
        <DialogTitle>Change password</DialogTitle>
        <DialogDescription>Enter your current password, then choose a new one. You will stay signed in.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="staff-current-password">Current password</Label>
          <Input id="staff-current-password" type="password" autoComplete="current-password" required maxLength={128} disabled={busy} value={currentPassword} onChange={event => { setError(''); setCurrentPassword(event.target.value); }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="staff-new-password">New password</Label>
          <Input id="staff-new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} disabled={busy} value={newPassword} onChange={event => { setError(''); setNewPassword(event.target.value); }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="staff-confirm-new-password">Confirm new password</Label>
          <Input id="staff-confirm-new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} disabled={busy} value={confirmPassword} onChange={event => { setError(''); setConfirmPassword(event.target.value); }} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <footer className="flex justify-end gap-3 border-t pt-4">
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}Change password</Button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>;
}
