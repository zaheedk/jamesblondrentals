import { assertEquals } from 'jsr:@std/assert@1';
import { refundFailedRcmBooking, settleAirwallexRcmRefund } from './interim-rcm-refund.ts';

Deno.env.set('WINDCAVE_PXPOST_USERID','test');
Deno.env.set('WINDCAVE_PXPOST_KEY','test');
const id='12345678-1234-1234-1234-123456789012';
function store() {
  const state={claimed:false,status:'sending',cancelled:false,settlements:0,amountPaid:50};
  const db={
    rpc:async(name:string)=>{
      if(name==='interim_claim_rcm_refund') {
        const created=!state.claimed;state.claimed=true;state.cancelled=true;
        return {data:{created,refund:{id,amount:50,currency:'NZD'}},error:null};
      }
      if(name==='interim_finish_rcm_refund'){if(state.status!=='succeeded'){state.settlements++;state.amountPaid-=50;}state.status='succeeded';return {error:null};}
      throw new Error(name);
    },
    from:(table:string)=>{
      const q:any={update:(v:any)=>{state.status=v.status||state.status;return q;},eq:()=>q,neq:()=>q,select:()=>q,
        maybeSingle:async()=>({data:{id,payment_id:'p1',amount:50,currency:'NZD'},error:null}),
        single:async()=>({data:{intent_id:'intent1'},error:null}),then:(resolve:any)=>Promise.resolve({error:null}).then(resolve)};
      return q;
    }
  };
  return {db:db as any,state};
}
const p={id:'p1',reservation_id:'r1',status:'succeeded',amount:50,payment_type:'deposit',payment_method:'card',intent_id:'ABCDEF1234567890',provider:'windcave'} as const;
Deno.test('RCM failure refunds the exact card payment once and cancels locally',async()=>{
  const {db,state}=store();let calls=0;
  const deps:any={windcave:async(xml:string)=>{calls++;assertEquals(xml.includes('<Amount>50.00</Amount>'),true);assertEquals(xml.includes('<DpsTxnRef>ABCDEF1234567890</DpsTxnRef>'),true);return '<Txn><Success>1</Success><Authorized>1</Authorized><Amount>50</Amount><TxnType>Refund</TxnType><TxnId>1234567812341234</TxnId><DpsTxnRef>ABCDEF1234567891</DpsTxnRef><CurrencyName>NZD</CurrencyName></Txn>';}};
  await refundFailedRcmBooking(db,p,'RCM unavailable',deps);await refundFailedRcmBooking(db,p,'RCM unavailable',deps);
  assertEquals(calls,1);assertEquals(state.cancelled,true);assertEquals(state.status,'succeeded');assertEquals(state.amountPaid,0);
});
Deno.test('unclear card refund stays in review without reducing paid funds or resending',async()=>{
  const {db,state}=store();let calls=0;
  const deps:any={windcave:async()=>{calls++;throw new Error('timeout');}};
  await refundFailedRcmBooking(db,p,'RCM timeout',deps);await refundFailedRcmBooking(db,p,'RCM timeout',deps);
  assertEquals(calls,1);assertEquals(state.status,'review');assertEquals(state.cancelled,true);assertEquals(state.amountPaid,50);
});
Deno.test('Klarna refund uses a stable request and waits for matched successful provider evidence',async()=>{
  const {db,state}=store();let calls=0;
  const deps:any={airwallex:async(method:string,path:string,payload:any)=>{calls++;assertEquals(path,'/api/v1/pa/refunds/create');assertEquals(payload.amount,50);assertEquals(payload.payment_intent_id,'intent1');assertEquals(payload.request_id,`jb-rcm-refund-${id}`);return {id:'refund1',status:'RECEIVED',amount:50,currency:'NZD',payment_intent_id:'intent1'};}};
  await refundFailedRcmBooking(db,{...p,provider:'airwallex',intent_id:'intent1',payment_method:'klarna'},'RCM rejected',deps);
  assertEquals(calls,1);assertEquals(state.status,'pending');assertEquals(state.amountPaid,50);
  await settleAirwallexRcmRefund(db,{id:'refund1',status:'ACCEPTED',amount:50,currency:'NZD',payment_intent_id:'intent1'});
  await settleAirwallexRcmRefund(db,{id:'refund1',status:'SETTLED',amount:50,currency:'NZD',payment_intent_id:'intent1'});
  assertEquals(state.settlements,1);assertEquals(state.amountPaid,0);
});
Deno.test('mismatched Klarna refund cannot change the ledger',async()=>{
  const {db,state}=store();let failed=false;
  try{await settleAirwallexRcmRefund(db,{id:'refund1',status:'SETTLED',amount:500,currency:'NZD',payment_intent_id:'intent1'});}catch{failed=true;}
  assertEquals(failed,true);assertEquals(state.amountPaid,50);assertEquals(state.settlements,0);
});