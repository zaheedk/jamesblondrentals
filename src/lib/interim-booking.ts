import { supabase } from "@/integrations/supabase/client";
// Owner decision (17 Dec 2026): the website searches, books and takes payment through RCM again; set true to return to our own booking service.
export const TEMPORARY_BOOKINGS = false;
export const temporaryBranches=[{code:"AKL",name:"West Auckland - Kelston"},{code:"AAP",name:"Auckland Airport"},{code:"CAP",name:"Christchurch Airport"},{code:"CHC",name:"Christchurch Central"},{code:"WLG",name:"Wellington CBD"},{code:"WLGAP",name:"Wellington Airport"},{code:"HML",name:"Hamilton"}];
export const legacyBranchCodes:Record<string,string>={"7":"AAP","9":"CAP","11":"WLG","13":"WLGAP","17":"HML","1":"AKL"};
export interface TemporarySearch { branch:string; pickup:string; dropoff:string; age:number; group:string; promo_code?:string; dropoff_branch?:string }
export interface TemporaryQuote {category:string;image_url?:string;vehicle_type:string;available?:boolean;next_available_date?:string;next_date_pending?:boolean;unavailable_message?:string;days:number;daily_rate:number;rental:number;bond:number;count:number;class2:boolean;mileage:{allowance:string;per_km:number};extras?:TemporaryExtra[];after_hours?:{pickup:boolean;dropoff:boolean;fee:number;total:number};one_way_fee?:number;dropoff_branch?:string;insurance:{id:string;name:string;daily:number;total:number;excess:number;default:boolean}[];pricing_note:string}
export interface TemporaryExtra {id:string;name:string;group:string;unit_price:number;daily:boolean;total:number;max_qty:number}
export const dollars=(n:number)=>new Intl.NumberFormat("en-NZ",{style:"currency",currency:"NZD"}).format(n);
export async function interimApi<T>(body:Record<string,unknown>):Promise<T>{
  const {data,error}=await supabase.functions.invoke("interim-bookings",{body});
  if(error){let message=error.message;try{const response=error.context as Response;const value=await response.json();message=value.error||message;}catch{}throw new Error(message);}
  if(data?.error)throw new Error(data.error);
  return data as T;
}