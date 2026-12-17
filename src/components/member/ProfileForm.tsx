import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { Loader2, Save, User, CreditCard, MapPin, Phone, Mail, Globe, Calendar, Hash } from 'lucide-react';
import { syncToRcm } from '@/lib/rcm-sync';
import { BIRTH_DATE_MESSAGE, LICENCE_EXPIRY_MESSAGE, isValidBirthDate, isValidLicenceExpiry } from '@/lib/profile-dates';

interface ProfileData {
  first_name: string;
  last_name: string;
  mobile: string;
  dob: string;
  license_number: string;
  license_expiry: string;
  license_country: string;
  address: string;
  suburb: string;
  city: string;
  postcode: string;
  country: string;
  occupation: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
}

const initialData: ProfileData = {
  first_name: '',
  last_name: '',
  mobile: '',
  dob: '',
  license_number: '',
  license_expiry: '',
  license_country: 'New Zealand',
  address: '',
  suburb: '',
  city: '',
  postcode: '',
  country: 'New Zealand',
  occupation: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
};

function FieldWithIcon({ icon: Icon, label, required, children }: {
  icon: React.ElementType;
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="w-3.5 h-3.5" />
        {label}
        {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
    </div>
  );
}

export default function ProfileForm() {
  const { user } = useAuth();
  const [form, setForm] = useState<ProfileData>(initialData);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [existingId, setExistingId] = useState<string | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    const request = ++generation.current;
    setForm(initialData); setExistingId(null); setLoading(true);
    if (!user) return;
    loadProfile(request);
    return () => { generation.current++; };
  }, [user]);

  const loadProfile = async (request: number) => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (request !== generation.current) return;
      if (data) {
        setExistingId(data.id);
        setForm({
          first_name: data.first_name || '',
          last_name: data.last_name || '',
          mobile: data.mobile || '',
          dob: data.dob || '',
          license_number: data.license_number || '',
          license_expiry: (data as any).license_expiry || '',
          license_country: (data as any).license_country || 'New Zealand',
          address: data.address || '',
          suburb: (data as any).suburb || '',
          city: data.city || '',
          postcode: data.postcode || '',
          country: data.country || 'New Zealand',
          occupation: (data as any).occupation || '',
          emergency_contact_name: (data as any).emergency_contact_name || '',
          emergency_contact_phone: (data as any).emergency_contact_phone || '',
        });
      } else {
        // No saved profile yet — pre-fill from the customer's most recent booking
        const { data: booking } = await supabase
          .from('bookings')
          .select('customer_first_name, customer_last_name, customer_mobile, customer_phone, customer_dob, customer_license_number, license_exp_date, license_issued, customer_address, customer_suburb, customer_state, customer_postcode, customer_country, occupation')
          .or(`user_id.eq.${user.id},customer_email.ilike."${(user.email || "").replace(/[\\%_]/g, "\\$&")}"`)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (request !== generation.current) return;
        if (booking) {
          setForm(prev => ({
            ...prev,
            first_name: booking.customer_first_name || '',
            last_name: booking.customer_last_name || '',
            mobile: booking.customer_mobile || booking.customer_phone || '',
            dob: booking.customer_dob || '',
            license_number: booking.customer_license_number || '',
            license_expiry: booking.license_exp_date || '',
            license_country: booking.license_issued || 'New Zealand',
            address: booking.customer_address || '',
            suburb: booking.customer_suburb || '',
            city: booking.customer_state || '',
            postcode: booking.customer_postcode || '',
            country: booking.customer_country || 'New Zealand',
            occupation: booking.occupation || '',
          }));
        }
      }
    } catch (err) {
      console.error('Error loading profile:', err);
    } finally {
      if (request === generation.current) setLoading(false);
    }
  };

  const handleChange = (field: keyof ProfileData, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    if (!user) return;
    if (!form.first_name.trim() || !form.last_name.trim()) {
      toast.error('First name and last name are required');
      return;
    }
    if (form.dob && !isValidBirthDate(form.dob)) {
      toast.error(BIRTH_DATE_MESSAGE);
      return;
    }
    if (form.license_expiry && !isValidLicenceExpiry(form.license_expiry)) {
      toast.error(LICENCE_EXPIRY_MESSAGE);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: user.email || '',
        mobile: form.mobile.trim() || null,
        dob: form.dob || null,
        license_number: form.license_number.trim() || null,
        license_expiry: form.license_expiry || null,
        license_country: form.license_country.trim() || null,
        address: form.address.trim() || null,
        suburb: form.suburb.trim() || null,
        city: form.city.trim() || null,
        postcode: form.postcode.trim() || null,
        country: form.country.trim() || null,
        occupation: form.occupation.trim().slice(0, 100) || null,
        emergency_contact_name: form.emergency_contact_name.trim().slice(0, 100) || null,
        emergency_contact_phone: form.emergency_contact_phone.trim().slice(0, 30) || null,
        user_id: user.id,
      };

      if (existingId) {
        const { error } = await supabase
          .from('customers')
          .update(payload)
          .eq('id', existingId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('customers')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        if (data) setExistingId(data.id);
      }

      toast.success('Profile saved successfully');
      await syncToRcm('profile');
    } catch (err: any) {
      console.error('Error saving profile:', err);
      toast.error(err.message || 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Personal Details */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10">
            <User className="w-4 h-4 text-primary" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Personal Details</h3>
        </div>
        <div className="rounded-lg border bg-card p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <FieldWithIcon icon={User} label="First Name" required>
              <Input
                value={form.first_name}
                onChange={e => handleChange('first_name', e.target.value)}
                className="h-11"
              />
            </FieldWithIcon>
            <FieldWithIcon icon={User} label="Last Name" required>
              <Input
                value={form.last_name}
                onChange={e => handleChange('last_name', e.target.value)}
                className="h-11"
              />
            </FieldWithIcon>
          </div>
          <FieldWithIcon icon={Mail} label="Email">
            <Input value={user?.email || ''} disabled className="h-11 bg-muted/50 text-muted-foreground" />
          </FieldWithIcon>
          <FieldWithIcon icon={Phone} label="Mobile">
            <Input
              value={form.mobile}
              onChange={e => handleChange('mobile', e.target.value)}
              placeholder="+64 21 123 4567"
              className="h-11"
            />
          </FieldWithIcon>
          <FieldWithIcon icon={Calendar} label="Date of Birth">
            <Input
              type="date"
              value={form.dob}
              min="1920-01-01"
              max={new Date().toISOString().slice(0, 10)}
              onChange={e => handleChange('dob', e.target.value)}
              className="h-11"
            />
          </FieldWithIcon>
        </div>
      </section>

      <Separator />

      {/* License Details */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10">
            <CreditCard className="w-4 h-4 text-primary" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Driver's License</h3>
        </div>
        <div className="rounded-lg border bg-card p-6 space-y-5">
          <FieldWithIcon icon={Hash} label="License Number">
            <Input
              value={form.license_number}
              onChange={e => handleChange('license_number', e.target.value)}
              className="h-11"
            />
          </FieldWithIcon>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <FieldWithIcon icon={Calendar} label="Date of Expiry">
              <Input
                type="date"
                value={form.license_expiry}
                min="1950-01-01"
                max="3000-12-31"
                onChange={e => handleChange('license_expiry', e.target.value)}
                className="h-11"
              />
            </FieldWithIcon>
            <FieldWithIcon icon={Globe} label="Licence issued in">
              <Input
                value={form.license_country}
                onChange={e => handleChange('license_country', e.target.value)}
                placeholder="New Zealand"
                className="h-11"
              />
            </FieldWithIcon>
          </div>
        </div>
      </section>

      <Separator />

      {/* Home Address */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10">
            <MapPin className="w-4 h-4 text-primary" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Home Address</h3>
        </div>
        <div className="rounded-lg border bg-card p-6 space-y-5">
          <FieldWithIcon icon={MapPin} label="Street Address">
            <Input
              value={form.address}
              onChange={e => handleChange('address', e.target.value)}
              placeholder="123 Queen Street"
              className="h-11"
            />
          </FieldWithIcon>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <FieldWithIcon icon={MapPin} label="Suburb">
              <Input
                value={form.suburb}
                onChange={e => handleChange('suburb', e.target.value)}
                className="h-11"
              />
            </FieldWithIcon>
            <FieldWithIcon icon={MapPin} label="City">
              <Input
                value={form.city}
                onChange={e => handleChange('city', e.target.value)}
                className="h-11"
              />
            </FieldWithIcon>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <FieldWithIcon icon={Hash} label="Postcode">
              <Input
                value={form.postcode}
                onChange={e => handleChange('postcode', e.target.value)}
                className="h-11"
              />
            </FieldWithIcon>
            <FieldWithIcon icon={Globe} label="Country">
              <Input
                value={form.country}
                onChange={e => handleChange('country', e.target.value)}
                className="h-11"
              />
            </FieldWithIcon>
          </div>
        </div>
      </section>

      {/* Save Button */}
      <div className="flex justify-end pt-2 pb-4">
        <Button onClick={handleSave} disabled={saving} size="lg" className="min-w-[160px]">
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          Save Profile
        </Button>
      </div>
    </div>
  );
}
