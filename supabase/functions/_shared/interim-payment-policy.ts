export type PaymentType = "deposit" | "full";
export type PaymentMethod = "card" | "klarna";
export interface AvailablePaymentMethod {name:string;active:boolean;transaction_currencies:string[]}
export function enabledCheckoutMethods(items:AvailablePaymentMethod[],currency="NZD"):PaymentMethod[] {
  return [...new Set(items.filter(m=>m.active&&(m.name==="card"||m.name==="klarna")&&(m.transaction_currencies.includes(currency)||m.transaction_currencies.includes("*"))).map(m=>m.name as PaymentMethod))];
}
export interface SavedPayment { intent_id:string|null; merchant_order_id:string; amount:number; currency:string }
export interface PaymentIntent { id:string; status?:string; amount?:number; currency?:string; merchant_order_id?:string; client_secret?:string }
export function paymentAmount(rental:number,insurance:number,type:PaymentType,includesGst:boolean) {
  if(!Number.isFinite(rental)||!Number.isFinite(insurance)||rental<=0||insurance<0)throw new Error("Invalid saved price.");
  const total=Math.round((rental+insurance)*(includesGst?1:1.15)*100)/100;
  return {total,amount:type==="deposit"?Math.min(50,total):total};
}
export function matchingIntent(saved:SavedPayment,intent:PaymentIntent) {
  return Boolean(saved.intent_id&&saved.intent_id===intent.id&&saved.merchant_order_id===intent.merchant_order_id&&Number(saved.amount)===intent.amount&&saved.currency===intent.currency);
}
export function successfulIntent(saved:SavedPayment,intent:PaymentIntent) {
  return matchingIntent(saved,intent)&&intent.status==="SUCCEEDED";
}
export async function verifyWebhook(raw:string,timestamp:string|null,signature:string|null,secret:string|undefined,now=Date.now()) {
  if(!secret||!timestamp||!/^\d+$/.test(timestamp)||!signature||!/^[a-fA-F0-9]{64}$/.test(signature))return false;
  if(Math.abs(now-Number(timestamp))>300000)return false;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const mac=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(timestamp+raw));
  const expected=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,"0")).join("");
  let diff=0;const actual=signature.toLowerCase();for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^actual.charCodeAt(i);
  return diff===0;
}