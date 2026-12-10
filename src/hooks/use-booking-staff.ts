import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRole } from './use-user-role';
import { staffMenuAllowed, staffSectionAllowed, type StaffAccess } from '../../supabase/functions/_shared/booking-staff-policy';
export function useBookingStaff() {
 const {user}=useAuth();const role=useUserRole();
 const result=useQuery({queryKey:['booking-staff-self',user?.id],enabled:!!user,queryFn:async()=>{if(!user)return null;const r=await supabase.from('booking_staff_access').select('*').eq('user_id',user.id).maybeSingle();if(r.error)throw r.error;return r.data as StaffAccess|null;}});
 const record=result.data;const active=!result.error&&!result.isLoading&&(record?record.active&&!record.deleted:role.isOfficeAdmin);
 const companyAdmin=active&&(record?record.staff_role==='company_admin':role.isAdmin);
 const allowed=(key:string)=>active&&(companyAdmin||(!record?role.isOfficeAdmin:staffSectionAllowed(record,key)));
 const permission=(key:string)=>active&&(companyAdmin||(!record?role.isOfficeAdmin:record.permissions[key]===true));
 const menu=(key:string)=>active&&(companyAdmin||(!record?role.isOfficeAdmin:staffMenuAllowed(record,key)));
 return {menu,record,isLoading:role.isLoading||result.isLoading,error:result.error,active,companyAdmin,allowed,permission};
}
