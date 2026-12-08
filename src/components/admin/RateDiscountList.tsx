import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from '@/components/ui/table';
import { ChevronLeft, ChevronRight, Download, ArrowUpDown, Archive } from 'lucide-react';
import type { SetupConfigRecord } from '@/lib/booking-system-setup';
import { filterRateDiscounts, discountColumns, discountCell, discountCsv } from '@/lib/rate-discount-setup';

export default function RateDiscountList({ records, onEdit }: { records: SetupConfigRecord[]; onEdit: (r: SetupConfigRecord) => void }) {
 const [location,setLocation] = useState('all'); const [year,setYear] = useState('2026');
 const [search,setSearch] = useState(''); const [status,setStatus] = useState('active');
 const [size,setSize] = useState('20'); const [page,setPage] = useState(0); const [fixed,setFixed] = useState(true);
 const [sort,setSort] = useState({ key:'source_row', descending:false });
 const locations = [...new Set(records.filter(r=>r.kind==='rate_discount').map(r=>String(r.data.pickup_location)))].filter(l=>l && l!=='All').sort();
 const years = [...new Set(['2026','2027',String(new Date().getFullYear()),...records.filter(r=>r.kind==='rate_discount'&&r.data.pickup_from).map(r=>String(r.data.pickup_from).slice(0,4))])].sort();
 const rows = filterRateDiscounts(records,location,year,search,status).sort((a,b)=>{
  const x=sort.key==='name'?a.name:a.data[sort.key]; const y=sort.key==='name'?b.name:b.data[sort.key];
  return (typeof x==='number' && typeof y==='number' ? x-y : String(x??'').localeCompare(String(y??''),undefined,{numeric:true}))*(sort.descending?-1:1);
 });
 const limit=size==='all'?Math.max(rows.length,1):Number(size); const pages=Math.max(1,Math.ceil(rows.length/limit));
 const current=Math.min(page,pages-1); const visible=rows.slice(current*limit,(current+1)*limit);
 const update=(setter:(value:string)=>void,value:string)=>{setter(value);setPage(0);};
 const exportRows=()=>{const url=URL.createObjectURL(new Blob([discountCsv(rows)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='rate-discounts.csv';a.click();URL.revokeObjectURL(url);};
 return <div className="space-y-3 min-w-0">
  <div className="management-toolbar flex flex-wrap items-end gap-3">
   <div className="w-full sm:w-44 space-y-1"><Label>Pickup location</Label><Select value={location} onValueChange={v=>update(setLocation,v)}><SelectTrigger aria-label="Discount pickup location"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All locations</SelectItem>{locations.map(l=><SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent></Select></div>
   <div className="w-40 space-y-1"><Label>Pickup from year</Label><Select value={year} onValueChange={v=>update(setYear,v)}><SelectTrigger aria-label="Discount pickup from year"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All years</SelectItem>{years.map(y=><SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent></Select></div>
   <div className="w-36 space-y-1"><Label>Status</Label><Select value={status} onValueChange={v=>update(setStatus,v)}><SelectTrigger aria-label="Discount status"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Archived</SelectItem><SelectItem value="all">All</SelectItem></SelectContent></Select></div>
   <div className="flex items-center gap-2 pb-2"><Switch id="discount-fixed" checked={fixed} onCheckedChange={setFixed}/><Label htmlFor="discount-fixed">Fixed headers</Label></div>
  </div>
  <div className="flex flex-wrap items-center gap-3">
   <Label>Show</Label><Select value={size} onValueChange={v=>update(setSize,v)}><SelectTrigger className="w-24" aria-label="Discount entries per page"><SelectValue/></SelectTrigger><SelectContent>{['20','50','100','all'].map(v=><SelectItem key={v} value={v}>{v==='all'?'All':v}</SelectItem>)}</SelectContent></Select><span className="text-sm">entries</span>
   <Button size="icon" variant="outline" aria-label="Export filtered discounts" title="Export filtered discounts" onClick={exportRows} disabled={!rows.length}><Download className="h-4 w-4"/></Button>
   <Input className="w-full sm:w-72 sm:ml-auto" aria-label="Filter rate discounts" placeholder="Filter discounts…" value={search} onChange={e=>update(setSearch,e.target.value)}/>
  </div>
  <div className="management-table border rounded-md bg-card [&>div]:max-h-[65vh]">
   <Table className="min-w-[1500px] text-xs"><TableHeader className={fixed?'sticky top-0 z-10 bg-muted':''}><TableRow>{discountColumns.map(([key,label])=><TableHead key={key} className="whitespace-nowrap"><Button size="sm" variant="ghost" className="h-auto p-0 text-xs" onClick={()=>setSort({key,descending:sort.key===key?!sort.descending:false})}>{label}<ArrowUpDown className="h-3 w-3 ml-1"/></Button></TableHead>)}<TableHead>Archive</TableHead></TableRow></TableHeader>
    <TableBody>{visible.map(r=><TableRow key={r.id}>{discountColumns.map(([key])=><TableCell key={key} className={key==='category_name'?'min-w-48':'whitespace-nowrap'}>{key==='name'?<Button variant="link" className="h-auto p-0 text-xs" onClick={()=>onEdit(r)}>{r.name}</Button>:discountCell(r,key)}</TableCell>)}<TableCell><Button size="icon" variant="ghost" aria-label={`Archive ${r.name} row ${r.data.source_row ?? ''}`} title="Review and archive discount" disabled={!r.active} onClick={()=>onEdit({...r,active:false})}><Archive className="h-3.5 w-3.5"/></Button></TableCell></TableRow>)}</TableBody>
   </Table>{!rows.length&&<p className="py-12 text-sm text-center text-muted-foreground">No matching rate discounts.</p>}
  </div>
  <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"><div className="flex items-center gap-2"><Button size="icon" variant="outline" aria-label="Previous discount page" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft className="h-4 w-4"/></Button><span>{current+1} / {pages}</span><Button size="icon" variant="outline" aria-label="Next discount page" disabled={current>=pages-1} onClick={()=>setPage(current+1)}><ChevronRight className="h-4 w-4"/></Button></div><span>Showing {rows.length?current*limit+1:0} to {Math.min((current+1)*limit,rows.length)} of {rows.length} entries</span></div>
 </div>;
}