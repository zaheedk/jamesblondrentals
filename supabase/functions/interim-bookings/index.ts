import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.0";
import rawSource from "./source-data.json" with { type: "json" };
import { BRANCHES, available, displaySearchResults, quote, timestamp, validateSearch, type Search, type Vehicle, type Occupancy } from "./engine.ts";
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors';
import { notifyStaff, type StaffReservation } from "./staff-email.ts";
import { checkOpen, selectExtras, type HoursConfig } from "./extras.ts";
import { sendBookingConfirmation } from "../_shared/customer-booking-confirmation.ts";
import { paymentAction } from "./payments.ts";
import { reconcile, type Attempt } from "../_shared/interim-payment-service.ts";
import { compareBookingCategories } from "../_shared/booking-category-order.ts";
import { brokerAction } from "./broker.ts";
import { alertRcmStaff, createRcmBooking } from "../_shared/rcm-booking.ts";
import { applyRcmSearch, rcmSearchSnapshot } from "../_shared/rcm-availability.ts";
// Temporary booking desk staff (need the moderator role) get the whole desk.
const SHEET_STAFF_EMAILS=["frontdesk@jamesblond.co.nz"];

const cors={...corsHeaders,"Access-Control-Allow-Methods":"POST, OPTIONS"};
const cleanRows=(rows:Record<string,unknown>[])=>rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,value==null?"":String(value)])));
const baseSource={...rawSource,insurance:cleanRows(rawSource.insurance),extras:cleanRows(rawSource.extras),mileage:cleanRows(rawSource.mileage)};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const fail=(e: {message:string}|null)=>{if(e)throw new Error(e.message);};
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{headers:cors});
  if(req.method!=="POST")return respond({error:"Method not allowed"},405);
  try {
    if(Number(req.headers.get("content-length") || 0)>60000) return respond({error:"Request too large"},413);
    const raw=await req.text();if(raw.length>60000)return respond({error:"Request too large"},413);
    const body=JSON.parse(raw);
    const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!url||!key)throw new Error("Online booking is not configured. Please call us.");
    const db=createClient(url,key,{auth:{persistSession:false}});
    if(body.action==="broker"){if(req.headers.get("x-broker-service")!==key)return respond({error:"Forbidden"},403);return respond(await brokerAction(db,body,{...baseSource,hours:await loadHours()}));}
    if(["payment_info","payment_create","payment_verify"].includes(body.action))return respond(await paymentAction(db,body));
    async function emailStaff(requestId:string){
      let recordId="";
      return await notifyStaff({
        load:async()=>{const result=await db.from("interim_reservations").select("*").eq("request_id",requestId).single();fail(result.error);recordId=result.data.id;return result.data as StaffReservation;},
        claim:async(record,at)=>{
          let claim=db.from("interim_reservations").update({staff_email_status:"sending",staff_email_attempted_at:at,staff_email_first_attempt_at:record.staff_email_first_attempt_at||at,staff_email_error:null}).eq("id",record.id).eq("staff_email_status",record.staff_email_status).is("staff_email_id",null);
          claim=record.staff_email_attempted_at?claim.eq("staff_email_attempted_at",record.staff_email_attempted_at):claim.is("staff_email_attempted_at",null);
          const result=await claim.select("id");fail(result.error);return (result.data?.length||0)===1;
        },
        mark:async update=>{fail((await db.from("interim_reservations").update(update).eq("id",recordId)).error);},
        vehicle:async id=>{const result=await db.from("interim_vehicles").select("registration,model").eq("id",id).single();fail(result.error);if(!result.data)throw new Error("Allocated vehicle not found.");return result.data;},
      },Deno.env.get("RESEND_API_KEY"));
    }
    async function loadHours(){
      const loc=await db.from("booking_location_settings").select("weekly_hours,after_hours_pickup,after_hours_fee,branches!booking_location_settings_location_id_fkey(code)");fail(loc.error);
      const hours:HoursConfig={};for(const row of (loc.data||[]) as any[]){const code=row.branches?.code;if(code)hours[code]={hours:Array.isArray(row.weekly_hours)?row.weekly_hours.map((h:any)=>({day:h.day,closed:h.closed,open:h.open,close:h.close,am_from:h.am_from,am_until:h.am_until,pm_from:h.pm_from,pm_until:h.pm_until})):[],after_hours:row.after_hours_pickup===true&&Number(row.after_hours_fee)>0,fee:Number(row.after_hours_fee)||0};}
      return hours;
    }
    async function seed(){
      const existing=await db.from("interim_settings").select("id").eq("id","main").maybeSingle();fail(existing.error);
      if(existing.data)return;
      // Only this deployed, reviewed source can initialize data; callers cannot provide a fleet or pricing payload.
      fail((await db.from("interim_vehicles").upsert(baseSource.vehicles,{onConflict:"id",ignoreDuplicates:true})).error);
      for(let i=0;i<baseSource.occupancies.length;i+=100)fail((await db.from("interim_occupancies").upsert(baseSource.occupancies.slice(i,i+100),{onConflict:"source_key",ignoreDuplicates:true})).error);
      fail((await db.from("interim_settings").upsert({id:"main",enabled:true,rates_include_gst:true,source_reviewed_at:baseSource.reviewed_at},{onConflict:"id",ignoreDuplicates:true})).error);
    }
    async function admin(){
      const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
      if(!token)throw new Error("Staff sign-in required.");
      const {data,error}=await db.auth.getUser(token);fail(error);
      if(!data.user || data.user.email?.toLowerCase()!=="zaheedk@gmail.com")throw new Error("Staff access denied.");
      const role=await db.rpc("has_role",{_user_id:data.user.id,_role:"admin"});fail(role.error);
      if(!role.data)throw new Error("Staff access denied.");
    }
    async function sheetStaff(){
      const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
      if(!token)throw new Error("Staff sign-in required.");
      const {data,error}=await db.auth.getUser(token);fail(error);
      const email=data.user?.email?.toLowerCase();
      if(email==="zaheedk@gmail.com")return admin();
      if(!data.user||!SHEET_STAFF_EMAILS.includes(email||""))throw new Error("Staff access denied.");
      const mod=await db.rpc("has_role",{_user_id:data.user.id,_role:"moderator"});fail(mod.error);
      if(!mod.data)throw new Error("Staff access denied.");
    }
    if(body.action==="initialize"){
      await sheetStaff();
      await seed();
      return respond({ready:true,vehicles:baseSource.vehicles.length,imported_periods:baseSource.occupancies.length});
    }
    if(body.action==="admin"){
      await sheetStaff();
      const size=[10,25,50].includes(Number(body.page_size))?Number(body.page_size):25;
      const page=Math.max(1,Math.min(10000,Math.floor(Number(body.page)||1)));
      const [v,r,s,o]=await Promise.all([db.from("interim_vehicles").select("*").order("category"),db.from("interim_reservations").select("*",{count:"exact"}).order("created_at",{ascending:false}).range((page-1)*size,page*size-1),db.from("interim_settings").select("*").eq("id","main").maybeSingle(),db.from("interim_occupancies").select("*").eq("active",true).order("starts_at").limit(1000)]);
      for(const result of [v,r,s,o])fail(result.error);
      const payments=await db.from("interim_payment_attempts").select("id,reservation_id,payment_type,payment_method,amount,total,status,intent_id,error,notification_status").in("reservation_id",(r.data||[]).map(row=>row.id)).order("created_at",{ascending:false});fail(payments.error);
      return respond({vehicles:v.data,reservations:r.data,settings:s.data,occupancies:o.data,total:r.count||0,payments:payments.data});
    }
    if(body.action==="staff_verify_payment"){
      await sheetStaff();if(!/^[0-9a-f-]{36}$/i.test(String(body.id)))throw new Error("Invalid payment identifier.");
      const attempt=await db.from("interim_payment_attempts").select("*").eq("id",body.id).single();fail(attempt.error);
      return respond(await reconcile(db,attempt.data as Attempt));
    }
    if(body.action==="staff_update"){
      await sheetStaff();
      fail((await db.rpc("interim_staff_update",{_id:body.id,_status:body.status,_note:String(body.note||"").slice(0,2000)})).error);
      return respond({success:true});
    }
    if(body.action==="retry_customer_confirmation"){
      await sheetStaff();
      if(!/^[0-9a-f-]{36}$/i.test(String(body.id)))throw new Error("Invalid booking identifier.");
      return respond({notification_status:await sendBookingConfirmation(db,body.id)});
    }
    if(body.action==="retry_notification"){
      await sheetStaff();
      if(!/^[0-9a-f-]{36}$/i.test(String(body.id)))throw new Error("Invalid booking identifier.");
      const record=await db.from("interim_reservations").select("request_id").eq("id",body.id).single();fail(record.error);
      if(!record.data)throw new Error("Booking request not found.");
      return respond({notification_status:await emailStaff(record.data.request_id)});
    }
    if(body.action==="vehicle_update"){
      await sheetStaff();
      fail((await db.rpc("interim_vehicle_update",{_vehicle:body.id,_blocked:body.blocked===true,_reason:String(body.reason||"").slice(0,500),_release_occupancy:body.occupancy_id||null})).error);
      return respond({success:true});
    }
    if(body.action==="rcm_booking_save"){
      await sheetStaff();
      if(!/^[0-9a-f-]{36}$/i.test(String(body.request_id)))throw new Error("Invalid request identifier.");
      if(body.id!=null&&!/^[0-9a-f-]{36}$/i.test(String(body.id)))throw new Error("Invalid RCM booking identifier.");
      const iso=(value:unknown)=>{const time=Date.parse(String(value||""));if(!Number.isFinite(time))throw new Error("Enter valid pickup and return times.");return new Date(time).toISOString();};
      const result=await db.rpc("interim_rcm_booking_save",{_request_id:body.request_id,_vehicle:String(body.vehicle_id||""),_reference:String(body.reference||""),_pickup_branch:String(body.pickup_branch||""),_dropoff_branch:String(body.dropoff_branch||""),_start:iso(body.starts_at),_end:iso(body.ends_at),_note:String(body.note||"").slice(0,2000),_customer_name:String(body.customer_name||""),_customer_email:String(body.customer_email||""),_customer_phone:String(body.customer_phone||""),_id:body.id||null});fail(result.error);
      return respond({success:true,booking:result.data});
    }
    if(body.action==="rcm_booking_cancel"){
      await sheetStaff();
      if(!/^[0-9a-f-]{36}$/i.test(String(body.id)))throw new Error("Invalid RCM booking identifier.");
      fail((await db.rpc("interim_rcm_booking_cancel",{_id:body.id})).error);
      return respond({success:true});
    }
    if(body.action==="pause"){
      await sheetStaff();fail((await db.from("interim_settings").update({enabled:body.enabled===true}).eq("id","main")).error);return respond({success:true});
    }
    if(["config","search","reserve"].includes(body.action))await seed();
    const settings=await db.from("interim_settings").select("*").eq("id","main").maybeSingle();fail(settings.error);
    if(body.action==="config")return respond({hours:await loadHours(),branches:BRANCHES,enabled:settings.data?.enabled===true,reviewed_at:settings.data?.source_reviewed_at,temporary:true});
    if(!settings.data?.enabled) return respond({error:"Please call 0800 525 663 to make your booking."},503);
    const s=body.search as Search;validateSearch(s);
    const hours=await loadHours();
    const source={...baseSource,hours};
    checkOpen(hours,s.branch,s.pickup,s.dropoff);
    // Start RCM alongside local fleet/occupancy reads, then reconcile before returning Step 2.
    const rcmSearchP=body.action==="search"?db.from("booking_broker_contracts").select("response").eq("method","step1").maybeSingle().then(r=>rcmSearchSnapshot({branch:s.branch,pickup:s.pickup,dropoff:s.dropoff,age:s.age},(r.data?.response as any)?.results||{})).catch(()=>null):null;
    const withRcm=async<T extends {category:string;count:number;available?:boolean;next_available_date?:string;unavailable_message?:string}>(rows:T[])=>applyRcmSearch(rows,rcmSearchP?await rcmSearchP:null,body.include_unavailable===true);
    if(body.action==="reserve" && /^[0-9a-f-]{36}$/i.test(String(body.request_id))){
      const previous=await db.from("interim_reservations").select("reference,status,quote,payment_status,customer_email,branch,starts_at,ends_at").eq("request_id",body.request_id).maybeSingle();fail(previous.error);
      if(previous.data){if(previous.data.customer_email!==String(body.email||"").trim().toLowerCase()||previous.data.branch!==s.branch||Date.parse(previous.data.starts_at)!==timestamp(s.pickup)||Date.parse(previous.data.ends_at)!==timestamp(s.dropoff))throw new Error("Request identifier does not match.");const notification_status=await emailStaff(body.request_id);return respond({reference:previous.data.reference,status:previous.data.status,quote:previous.data.quote,payment_status:previous.data.payment_status,notification_status});}
    }
    const vs=await db.from("interim_vehicles").select("*");fail(vs.error);
    const occupancies:Occupancy[]=[];
    for(let offset=0;;offset+=1000){const o=await db.from("interim_occupancies").select("vehicle_id,starts_at,ends_at,pickup_branch,dropoff_branch,active").eq("active",true).order("id").range(offset,offset+999);fail(o.error);occupancies.push(...(o.data||[]));if((o.data?.length||0)<1000)break;}
    const vehicles=vs.data as Vehicle[];
    if(body.action==="search" && body.include_unavailable===true) return respond({temporary:true,reviewed_at:settings.data.source_reviewed_at,results:await withRcm(displaySearchResults(vehicles,s,occupancies,source).sort((a,b)=>compareBookingCategories(a.category,b.category))),messages:[]});
    const groups=new Map<string,{quote:ReturnType<typeof quote>;ids:string[]}>();const messages=new Set<string>();
    for(const v of vehicles){
      if(s.group && s.group!=="All" && v.vehicle_type!==s.group)continue;
      if(!available(v,s,occupancies))continue;
      try {const q=quote(v,s,source);const current=groups.get(v.category);if(current)current.ids.push(v.id);else groups.set(v.category,{quote:q,ids:[v.id]});}catch(e){messages.add(e instanceof Error?e.message:"Staff verification required.");}
    }
    if(body.action==="search")return respond({temporary:true,reviewed_at:settings.data.source_reviewed_at,results:await withRcm([...groups.values()].map(g=>({...g.quote,count:g.ids.length})).sort((a,b)=>compareBookingCategories(a.category,b.category))),messages:[...messages],blocked_vehicle_count:vehicles.filter(v=>v.status!=="clear").length});
    if(body.action!=="reserve")return respond({error:"Unknown action"},400);
    const selected=groups.get(String(body.category));if(!selected)throw new Error("That category is no longer available; please search again.");
    const name=String(body.name||"").trim(),email=String(body.email||"").trim().toLowerCase(),phone=String(body.phone||"").trim();
    if(name.length<2||name.length>120||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||!/^\+?[\d ()-]{8,25}$/.test(phone))throw new Error("Please enter your name, valid email and phone number.");
    if(body.consent!==true || (selected.quote.class2 && body.class2!==true))throw new Error("Please confirm the booking conditions and required licence.");
    if(!/^[0-9a-f-]{36}$/i.test(String(body.request_id)))throw new Error("Invalid request identifier.");
    const insurance=selected.quote.insurance.find(i=>i.id===String(body.insurance_id));if(!insurance)throw new Error("Choose an available insurance option.");
    // Stable request IDs are retried explicitly, never auto-replayed after an ambiguous write.
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(`${email}|${req.headers.get("x-forwarded-for")?.split(",")[0]||"unknown"}`));
    const hash=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
    const allowed=await db.rpc("interim_allow_submission",{_key:hash});fail(allowed.error);if(!allowed.data)return respond({error:"Too many submissions. Please call us."},429);
    // Optional customer-entered driver age and flight number are recorded only; pricing keeps the searched age.
    const ageRaw=String(body.driver_age??"").trim(),flight=String(body.flight_number??"").trim().toUpperCase();
    if(ageRaw && (!/^\d{2}$/.test(ageRaw)||Number(ageRaw)<16||Number(ageRaw)>99))throw new Error("Please enter a valid driver age.");
    if(flight && !/^[A-Z0-9 -]{2,10}$/.test(flight))throw new Error("Please enter a valid flight number.");
    const extras=selectExtras(selected.quote.extras,body.extras);const afterHoursTotal=selected.quote.after_hours.total;
    const q={...selected.quote,selected_insurance:insurance,selected_extras:extras.selected,extras_total:extras.total,after_hours_total:afterHoursTotal,estimated_total:Math.round((selected.quote.rental+insurance.total+extras.total+afterHoursTotal)*100)/100,branch:s.branch,pickup:s.pickup,dropoff:s.dropoff,promo_code:s.promo_code?.trim()||"",...(ageRaw?{driver_age_entered:Number(ageRaw)}:{}),...(flight?{flight_number:flight}:{})};
    // Owner rule: book in RCM first (unpaid); only an RCM-confirmed booking is confirmed here.
    const setupRow=await db.from("booking_broker_contracts").select("response").eq("method","step1").maybeSingle();
    const details=[`Category: ${selected.quote.category}`,`Branch: ${s.branch}`,`Pickup: ${s.pickup}`,`Return: ${s.dropoff}`,`Customer: ${name}, ${email}, ${phone}`,`Website request: ${body.request_id}`];
    const remark=[`Website booking ${body.request_id}. Payment collected by James Blond website and recorded separately.`,`Insurance: ${insurance.name}`,`Extras: ${extras.selected.map((x:any)=>`${x.qty??1} x ${x.name}`).join(", ")||"none"}`,`Website total NZ$${q.estimated_total.toFixed(2)}`,flight?`Flight: ${flight}`:""].filter(Boolean).join(" | ");
    const rcm=await createRcmBooking({branch:s.branch,pickup:s.pickup,dropoff:s.dropoff,age:s.age,category:selected.quote.category},(setupRow.data?.response as any)?.results||{},{name,email,phone},remark);
    if(rcm.result==="unclear")await alertRcmStaff(`unclear-${body.request_id}`,"Check RCM — website booking may exist",["RCM did not clearly answer a website booking. The customer was NOT confirmed and no payment was taken. Check RCM for this booking and cancel or follow up.",`Reason: ${rcm.reason}`,"",...details]);
    if(rcm.result!=="booked")return respond({error:"Sorry, we couldn't confirm that vehicle for these dates. Please search again or call 0800 525 663."},409);
    (q as any).rcm_booking={reservationref:rcm.reservationref,reservationno:rcm.reservationno,booked_at:rcm.at};
    const result=await db.rpc("interim_submit",{_request_id:body.request_id,_candidates:selected.ids,_branch:s.branch,_start:new Date(timestamp(s.pickup)).toISOString(),_end:new Date(timestamp(s.dropoff)).toISOString(),_name:name,_email:email,_phone:phone,_age:s.age,_quote:q});
    if(result.error){await alertRcmStaff(`orphan-${body.request_id}`,`Cancel RCM booking ${rcm.reservationno}`,["RCM booking was created but our system could not save the website booking. Cancel it in RCM.",`RCM reservation: ${rcm.reservationno} (${rcm.reservationref})`,`Error: ${result.error.message}`,"",...details]);fail(result.error);}
    const notification_status=await emailStaff(body.request_id);
    return respond({...result.data,payment_status:"unpaid",notification_status});
  }catch(e){return respond({error:e instanceof Error?e.message:"Booking request failed. Please call us."},400);}
});