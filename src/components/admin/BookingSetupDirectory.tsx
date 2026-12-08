import { useState } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select,SelectTrigger,SelectValue,SelectContent,SelectItem } from '@/components/ui/select';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription } from '@/components/ui/dialog';
import { Tabs,TabsList,TabsTrigger,TabsContent } from '@/components/ui/tabs';
import { Table,TableHeader,TableHead,TableBody,TableRow,TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus,Pencil,Loader2,Save } from 'lucide-react';
import { toast } from 'sonner';
import type { Json } from '@/integrations/supabase/types';
import { locationDefaults,categoryDefaults,typeDefaults,locationSections,categorySections,typeSections,validateSetup,type SetupKind,type SetupField,type WeeklyHour,type DateException } from '@/lib/booking-setup';
import BookingHoursEditor from './BookingHoursEditor';
import { orderBookingCategories } from '@/lib/booking-category-display';
type Entry={id:string;code?:string;name:string;settings?:Record<string,unknown>};
const stripRecord=(r:Record<string,unknown>)=>Object.fromEntries(Object.entries(r).filter(([k])=>!['id','location_id','category_id','created_at','updated_at'].includes(k)));
function SetupEditor({kind,entry,locations,types,onClose,onSaved}:{kind:SetupKind;entry:Entry|null;locations:Entry[];types:Entry[];onClose:()=>void;onSaved:()=>void}) {
 const defaults=kind==='location'?locationDefaults:kind==='category'?categoryDefaults:typeDefaults;
 const sections=kind==='location'?locationSections:kind==='category'?categorySections:typeSections;
 const [name,setName]=useState(entry?.name||''); const [code,setCode]=useState(entry?.code||'');
 const [values,setValues]=useState<Record<string,unknown>>({...defaults,...entry?.settings}); const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const set=(key:string,value:unknown)=>{setError('');setValues(v=>({...v,[key]:value}));};
 const field=(f:SetupField)=>{
  const id='setup-'+f.key;
  if(f.type==='boolean')return <div key={f.key} className="flex items-center gap-3 py-2"><Checkbox id={id} checked={values[f.key]===true} onCheckedChange={v=>set(f.key,v===true)}/><Label htmlFor={id}>{f.label}</Label></div>;
  if(f.type==='categoryType'||f.type==='location'||f.type==='select'){
   const options=f.type==='categoryType'?types.map(x=>({value:x.id,label:x.name})):f.type==='location'?locations.filter(x=>x.id!==entry?.id).map(x=>({value:x.id,label:x.name})):f.options||[];
   return <div key={f.key} className="space-y-2"><Label htmlFor={id}>{f.label}</Label><Select value={String(values[f.key]||'none')} onValueChange={v=>set(f.key,v==='none'?null:v)}><SelectTrigger id={id}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Not set</SelectItem>{options.map(x=><SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent></Select></div>;
  }
  return <div key={f.key} className={`space-y-2 ${f.type==='textarea'?'sm:col-span-2':''}`}><Label htmlFor={id}>{f.label}</Label>{f.type==='textarea'?<Textarea id={id} maxLength={f.max||4000} value={String(values[f.key]||'')} onChange={e=>set(f.key,e.target.value)}/>:<Input id={id} type={f.type==='number'?'number':f.type==='time'?'time':f.type==='email'?'email':'text'} min={f.type==='number'?0:undefined} step={f.type==='number'?(['turnaround_hours','emission_rate','after_hours_fee','unattended_return_fee'].includes(f.key)?'0.01':'1'):undefined} maxLength={f.max||120} value={values[f.key]==null?'':String(values[f.key])} onChange={e=>set(f.key,f.type==='number'?(e.target.value===''?null:Number(e.target.value)):f.type==='time'?(e.target.value||null):e.target.value)}/>}</div>;
 };
 const save=async()=>{
  setError('');
  try{
   if(!name.trim()||name.trim().length>80)throw new Error('Enter a name of up to 80 characters');
   if(kind!=='type'&&(!code.trim()||code.trim().length>20))throw new Error('Enter a code of up to 20 characters');
   validateSetup(kind,values);
   setSaving(true);
   if(kind==='type'){
    const payload={name:name.trim(),rate_basis:String(values.rate_basis),sort_order:String(values.sort_order||''),plate_type:String(values.plate_type||''),toll_vehicle_description:String(values.toll_vehicle_description||'')};
    const result=entry?await supabase.from('booking_category_types').update(payload).eq('id',entry.id).select('id').single():await supabase.from('booking_category_types').insert(payload).select('id').single();
    if(result.error)throw result.error;
   }else{
    const result=await supabase.rpc('booking_save_directory',{_kind:kind,_id:entry?.id??null,_code:code.trim(),_name:name.trim(),_settings:values as Json});
    if(result.error)throw result.error;
   }
   toast.success(kind==='location'?'Location saved':kind==='category'?'Category saved':'Category type saved');onSaved();onClose();
  }catch(e){
   if(e instanceof z.ZodError){const issue=e.issues[0];const key=String(issue?.path[0]||'');const label=sections.flatMap(s=>s.fields).find(f=>f.key===key)?.label||'Details';setError(key==='type_id'?'Choose a category type before saving.':label+': '+(issue?.message||'Check this value'));}
   else setError(e instanceof Error?e.message:typeof e==='object'&&e&&'message'in e?String(e.message):'Unable to save');
  }finally{setSaving(false);}
 };
 return <Dialog open onOpenChange={o=>{if(!o&&!saving)onClose();}}><DialogContent className="management-theme max-w-4xl p-0 gap-0 max-h-[92dvh] overflow-hidden flex flex-col"><DialogHeader className="management-editor-header text-left"><DialogTitle>{entry?'Edit':'Add'} {kind==='type'?'category type':kind}</DialogTitle><DialogDescription>{entry?.name||''}</DialogDescription></DialogHeader><Tabs defaultValue="details" className="flex flex-col flex-1 min-h-0"><TabsList className="rounded-none bg-card border-b h-auto shrink-0 p-2 flex flex-wrap justify-start">{sections.map(s=><TabsTrigger key={s.id} value={s.id}>{s.label}</TabsTrigger>)}</TabsList><div className="overflow-y-auto px-6 sm:px-8 min-h-0 flex-1">{sections.map(section=><TabsContent key={section.id} value={section.id} className="py-6 space-y-5">{section.id==='details'&&<div className="grid sm:grid-cols-2 gap-5 border-b pb-5"><div className="space-y-2"><Label htmlFor="setup-name">{kind==='location'?'Location name *':kind==='category'?'Category name *':'Category type name *'}</Label><Input id="setup-name" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></div>{kind!=='type'&&<div className="space-y-2"><Label htmlFor="setup-code">Code *</Label><Input id="setup-code" maxLength={20} value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/></div>}</div>}<div className="grid sm:grid-cols-2 gap-x-6 gap-y-5">{section.fields.map(field)}</div>{section.id==='hours'&&<BookingHoursEditor hours={values.weekly_hours as WeeklyHour[]} exceptions={values.date_exceptions as DateException[]} onHours={h=>set('weekly_hours',h)} onExceptions={h=>set('date_exceptions',h)}/>}</TabsContent>)}</div></Tabs>{error&&<p role="alert" className="text-destructive text-sm px-6 py-3 border-t">{error}</p>}<div className="flex justify-end gap-3 border-t bg-muted/30 px-6 py-4 shrink-0"><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={save} disabled={saving}>{saving?<Loader2 className="h-4 w-4 mr-2 animate-spin"/>:<Save className="h-4 w-4 mr-2"/>}Save {kind==='type'?'type':kind}</Button></div></DialogContent></Dialog>;
}
export default function BookingSetupDirectory({kind,userId,onSaved}:{kind:SetupKind;userId:string;onSaved:()=>void}) {
 const client=useQueryClient();const [search,setSearch]=useState('');const [editing,setEditing]=useState<Entry|null|undefined>();
 const {data,isLoading,error}=useQuery({queryKey:['booking-setup',userId,kind],queryFn:async()=>{
  const [locations,categories,types,locationSettings,categorySettings]=await Promise.all([supabase.from('branches').select('*').order('name'),supabase.from('vehicle_categories').select('*').order('name'),supabase.from('booking_category_types').select('*').order('sort_order').order('name'),supabase.from('booking_location_settings').select('*'),supabase.from('booking_category_settings').select('*')]);
  for(const r of [locations,categories,types,locationSettings,categorySettings])if(r.error)throw r.error;
  const l=(locations.data||[]).map(x=>({...x,settings:stripRecord((locationSettings.data||[]).find(d=>d.location_id===x.id)||{})}));
  const c=(categories.data||[]).map(x=>({...x,settings:stripRecord((categorySettings.data||[]).find(d=>d.category_id===x.id)||{})}));
  const t=(types.data||[]).map(x=>({...x,settings:stripRecord(x)}));
  return {locations:l,categories:orderBookingCategories(c,categorySettings.data||[],types.data||[]),types:t};
 }});
 const rows:Entry[]=kind==='location'?data?.locations||[]:kind==='category'?data?.categories||[]:data?.types||[];
 const filtered=rows.filter(r=>[r.name,r.code,r.settings?.city,r.settings?.email].join(' ').toLowerCase().includes(search.toLowerCase()));
 const refresh=()=>{client.invalidateQueries({queryKey:['booking-setup',userId]});onSaved();};
 return <section className="space-y-5">{kind==='category'&&<div className="flex gap-2 border-b pb-4"><Button asChild variant="outline"><a href="/admin/management?view=category-types">Category types</a></Button></div>}<div className="management-toolbar flex flex-wrap justify-between gap-3"><Input className="max-w-sm" aria-label={'Search '+kind+' directory'} placeholder="Search name or code" value={search} onChange={e=>setSearch(e.target.value)}/><Button onClick={()=>setEditing(null)}><Plus className="h-4 w-4 mr-2"/>Add {kind==='type'?'category type':kind}</Button></div>{isLoading?<Loader2 className="h-6 w-6 animate-spin"/>:error?<p role="alert" className="text-destructive">{error.message}</p>:<div className="management-table bg-card rounded-md border overflow-x-auto"><Table><TableHeader><TableRow>{kind!=='type'&&<TableHead>Code</TableHead>}<TableHead>Name</TableHead>{kind==='location'?<><TableHead>City / region</TableHead><TableHead>Email</TableHead><TableHead>Pickup / return</TableHead></>:kind==='category'?<><TableHead>Type</TableHead><TableHead>Minimum age</TableHead><TableHead>Renting</TableHead></>:<><TableHead>Rate basis</TableHead><TableHead>Order</TableHead></>}<TableHead className="text-right">Edit</TableHead></TableRow></TableHeader><TableBody>{filtered.map(r=><TableRow key={r.id}>{kind!=='type'&&<TableCell className="font-medium">{r.code}</TableCell>}<TableCell>{r.name}</TableCell>{kind==='location'?<><TableCell>{[r.settings?.city,r.settings?.region].filter(Boolean).join(', ')||'Not set'}</TableCell><TableCell>{String(r.settings?.email||'Not set')}</TableCell><TableCell>{Object.keys(r.settings||{}).length?<span>{r.settings?.allow_pickup?'Pickup':'—'} / {r.settings?.allow_dropoff?'Return':'—'}</span>:<Badge variant="outline">Needs setup</Badge>}</TableCell></>:kind==='category'?<><TableCell>{data?.types.find(t=>t.id===r.settings?.type_id)?.name||'Not set'}</TableCell><TableCell>{String(r.settings?.minimum_age??'Not set')}</TableCell><TableCell>{r.settings?.renting===undefined?<Badge variant="outline">Needs setup</Badge>:r.settings.renting?'Yes':'No'}</TableCell></>:<><TableCell>{r.settings?.rate_basis==='24_hour'?'24-hour periods':r.settings?.rate_basis==='calendar_day'?'Calendar days':'Per night'}</TableCell><TableCell>{String(r.settings?.sort_order||'—')}</TableCell></>}<TableCell className="text-right"><Button size="icon" variant="ghost" aria-label={'Edit '+r.name} onClick={()=>setEditing(r)}><Pencil className="h-4 w-4"/></Button></TableCell></TableRow>)}</TableBody></Table>{!filtered.length&&<p className="text-center text-sm text-muted-foreground py-12">No {kind==='type'?'category types':kind==='location'?'locations':'categories'} recorded.</p>}</div>}{editing!==undefined&&<SetupEditor kind={kind} entry={editing} locations={data?.locations||[]} types={data?.types||[]} onClose={()=>setEditing(undefined)} onSaved={refresh}/>}</section>;
}
