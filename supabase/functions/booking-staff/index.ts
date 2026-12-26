import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { customerAccess, AccessError } from '../_shared/customer-access.ts';
import { staffPermissions, staffMenus, accessLevels } from '../_shared/booking-staff-policy.ts';
import { staffPasswordError, setStaffPassword, requestStaffPasswordRecovery } from '../_shared/booking-staff-password.ts';
import { setStaffEmail } from '../_shared/booking-staff-email.ts';
const json = (data: unknown, status=200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const Details = z.object({ first_name:z.string().trim().min(1).max(80),last_name:z.string().trim().min(1).max(80),username:z.string().max(80),title:z.string().max(120),email:z.string().trim().email().max(254),phone:z.string().max(30),location_id:z.string().uuid().nullable(),staff_role:z.enum(['company_admin','standard']),access_level:z.enum(['head_office_manager','head_office_operator','location_manager','location_operator']),permissions:z.record(z.boolean()).refine(p=>Object.keys(p).every(k=>k in staffPermissions)),menus:z.record(z.boolean()).refine(p=>Object.keys(p).every(k=>k in staffMenus)),notes:z.string().max(4000),active:z.boolean(),deleted:z.boolean() }).strict();
const Body=z.discriminatedUnion('action',[
 z.object({action:z.literal('list')}),z.object({action:z.literal('history'),userId:z.string().uuid()}),
 z.object({action:z.literal('save'),userId:z.string().uuid().nullable(),revision:z.number().int().min(0),details:Details,password:z.string().optional()}),
 z.object({action:z.literal('invite'),userId:z.string().uuid()}),z.object({action:z.literal('reset'),userId:z.string().uuid()})
]);
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 try {
  const access=await customerAccess(req);
  const {data:isAdmin,error:adminError}=await access.admin.rpc('has_role',{_user_id:access.user.id,_role:'admin'});
  if(adminError||isAdmin!==true)throw new AccessError('Company administrator access required',403);
  const text=await req.text();if(text.length>20000)return json({error:'Request too large'},413);
  const b=Body.parse(JSON.parse(text));
  if(b.action==='list'){
   const staff=await access.admin.from('booking_staff_access').select('*').order('last_name');if(staff.error)throw staff.error;
   const roles=await access.admin.from('user_roles').select('user_id,role').in('role',['admin','moderator']);if(roles.error)throw roles.error;
   const known=new Set(staff.data.map(s=>s.user_id));const legacy=[];
   for(const id of [...new Set((roles.data||[]).map(r=>r.user_id))]){
    if(known.has(id))continue;const {data,error}=await access.admin.auth.admin.getUserById(id);if(error)continue;
    legacy.push({user_id:id,email:data.user.email||'',first_name:'',last_name:'',username:'',title:'',phone:'',location_id:null,staff_role:roles.data.some(r=>r.user_id===id&&r.role==='admin')?'company_admin':'standard',access_level:'head_office_operator',permissions:Object.fromEntries(Object.keys(staffPermissions).map(k=>[k,true])),menus:Object.fromEntries(Object.keys(staffMenus).map(k=>[k,true])),notes:'',active:true,deleted:false,revision:0});
   }
   return json({staff:[...staff.data,...legacy]});
  }
  if(b.action==='history'){
   const h=await access.admin.from('booking_staff_history').select('id,action,created_at,changed_by').eq('staff_id',b.userId).order('created_at',{ascending:false}).limit(100);if(h.error)throw h.error;return json({history:h.data});
  }
  if(b.action==='save'){
   const d={...b.details,email:b.details.email.toLowerCase()};
   const passwordError=staffPasswordError(b.password);if(passwordError)return json({error:passwordError},400);
   if(b.password&&(!d.active||d.deleted))return json({error:'Enable staff access before setting a password'},400);
   if(d.staff_role==='standard'&&['location_manager','location_operator'].includes(d.access_level)&&!d.location_id)return json({error:'Choose the assigned location'},400);
   let id=b.userId;
   if(!id){
    // Paginate auth lookup; do not grant another account privileges from editable metadata.
    for(let page=1;!id;page++){
     const {data,error}=await access.admin.auth.admin.listUsers({page,perPage:1000});if(error)throw error;
     id=data.users.find(u=>u.email?.toLowerCase()===d.email.toLowerCase())?.id||null;
     if(data.users.length<1000)break;
    }
    if(!id){const {data,error}=await access.admin.auth.admin.createUser({email:d.email.toLowerCase(),email_confirm:false});if(error)throw error;id=data.user.id;}
   }
   const identity=await access.admin.auth.admin.getUserById(id);if(identity.error)throw identity.error;
   const previousEmail=identity.data.user.email||'';
   const emailUpdate=await setStaffEmail(id,previousEmail,d.email,(user,attributes)=>access.admin.auth.admin.updateUserById(user,attributes));
   if(emailUpdate.error)return json({error:emailUpdate.error},400);
   let saved:{data:number|null;error:{message:string}|null};
   try {
    saved=await access.admin.rpc('booking_staff_save',{_actor:access.user.id,_user:id,_revision:b.revision,_data:d});if(saved.error)throw saved.error;
   } catch(cause) {
    if(emailUpdate.changed){
     const restored=await setStaffEmail(id,d.email,previousEmail,(user,attributes)=>access.admin.auth.admin.updateUserById(user,attributes));
     if(restored.error)throw new Error('Staff details were not saved. Please check this user’s sign-in email before they sign in.');
    }
    throw cause;
   }
   // Apply credentials only after identity and revision-checked staff access have been saved.
   const credentialError=b.password?await setStaffPassword(id,b.password,(user,attributes)=>access.admin.auth.admin.updateUserById(user,attributes)):null;
   if(emailUpdate.changed)await access.admin.from('booking_staff_history').insert({staff_id:id,changed_by:access.user.id,action:'email_changed'});
   if(b.password&&!credentialError)await access.admin.from('booking_staff_history').insert({staff_id:id,changed_by:access.user.id,action:'password_set'});
   return json({userId:id,revision:saved.data,emailChanged:emailUpdate.changed,passwordError:credentialError,passwordChanged:!!b.password&&!credentialError});
  }
  const {data:s,error}=await access.admin.from('booking_staff_access').select('email,active,deleted').eq('user_id',b.userId).single();if(error||!s)throw new AccessError('Save staff details first',400);
  if(!s.active||s.deleted)throw new AccessError('Enable staff access before sending an account email',400);
  // Password recovery also activates an existing unconfirmed account without disclosing credentials to the administrator.
  const result=await requestStaffPasswordRecovery(s.email,(email,options)=>access.caller.auth.resetPasswordForEmail(email,options));if(result.error)throw result.error;
  await access.admin.from('booking_staff_history').insert({staff_id:b.userId,changed_by:access.user.id,action:b.action==='invite'?'activation_requested':'password_reset_requested'});
  return json({sent:true});
 }catch(e){return json({error:e instanceof Error?e.message:'Staff management unavailable'},e instanceof AccessError?e.status:400);}
});
