import { describe, expect, it } from 'vitest';
import { backendFor, bookingResults, brokerRepeat, rcmBrokerBooking, brokerReference, brokerSearch, collectedBalance, localDate, selectBrokerExtras } from '../supabase/functions/_shared/broker-jb-policy';

describe('QEEQ / Zuzuche own-system test', () => {
  it('uses the same endpoint for both server-selected booking providers', () => {
    for (const path of ['/agent/booking/v3.2/', '/agent-api/agent/booking/v3.2/', '/agent-api/agent/booking/v3.2']) {
      expect(backendFor(path, 'jb')).toBe('jb');
      expect(backendFor(path, 'rcm')).toBe('rcm');
    }
  });
  it('does not let a separate test address or a caller-selected provider change routing', () => {
    for (const backend of ['jb', 'rcm']) {
      expect(() => backendFor('/agent-api/agent/jb/booking/v3.2/', backend)).toThrow('shared broker endpoint');
      expect(() => backendFor('/agent-api/agent/rcm/booking/v3.2/', backend)).toThrow('shared broker endpoint');
    }
  });
  it('rejects invalid provider configuration rather than silently changing systems', () => {
    expect(() => backendFor('/agent-api/agent/booking/v3.2/', 'other')).toThrow('Agent configuration error');
  });
  it('keeps RCM location and age IDs instead of treating them as ages or array positions', () => {
    const setup={locations:[{id:17,location:'Hamilton'}],driverages:[{id:8,driverage:25}],categorytypes:[{id:1,vehiclecategorytype:'Car'}]};
    expect(brokerSearch({pickuplocationid:17,dropofflocationid:17,pickupdate:'18/01/2027',dropoffdate:'21/01/2027',pickuptime:'10:00',dropoffTime:'11:00',ageid:8,vehiclecategorytypeid:1},setup)).toEqual({branch:'HML',pickup:'2027-01-18T10:00',dropoff:'2027-01-21T11:00',age:25,group:'Car'});
  });
  it('rejects invalid calendar dates and times', () => {
    expect(() => localDate('31/02/2027','10:00')).toThrow();
    expect(() => localDate('18/01/2027','25:00')).toThrow();
  });
  it('shows zero owing when the broker collects all rental and insurance', () => expect(collectedBalance({agentcollected:1},500,100,0,0)).toEqual({total:600,collected:600,balance:0}));
  it('leaves uncollected extras and after-hours owing, with no bond in the rental balance', () => expect(collectedBalance({agentcollected:1},500,100,25,30)).toEqual({total:655,collected:600,balance:55}));
  it('includes extra fees only with an explicit collection instruction', () => expect(collectedBalance({agentcollected:1,agentcollectedfees:['extras','after_hours']},500,100,25,30)).toEqual({total:655,collected:655,balance:0}));
  it('never assumes a payment has been collected from the broker identity', () => expect(collectedBalance({},500,100,0,0).balance).toBe(600));
  it('rejects ambiguous payment collection flags', () => expect(() => collectedBalance({agentcollected:'yes'},500,100,0,0)).toThrow());
  it('rejects the supplied payment amount with instructions to use a flag', () => {
    expect(() => collectedBalance({agentcollected:'720'},600,120,0,0,0,'Zuzuche')).toThrow('use 1 for agent-collected or 0 for not collected; do not send a payment amount');
    expect(collectedBalance({agentcollected:'1'},600,120,0,0,0,'Zuzuche')).toEqual({total:720,collected:720,balance:0});
    expect(collectedBalance({agentcollected:'0'},600,120,0,0,0,'Zuzuche')).toEqual({total:720,collected:0,balance:720});
  });
  it('accepts the attached RCM agentrefno without changing existing reference precedence', () => {
    expect(brokerReference({agentrefno:'1000589835'})).toBe('1000589835');
    expect(brokerReference({refno:'existing',agentrefno:'1000589835'})).toBe('existing');
    expect(brokerReference({agentreference:' legacy '})).toBe('legacy');
    expect(brokerReference({})).toBe('');
  });
  it('prices optional fees at server values times quantity and rejects duplicates', () => {
    const options=[{id:5,totalfeeamount:50,maxquantity:3}];
    expect(selectBrokerExtras(options,[{id:5,qty:2,totalfeeamount:1}]).total).toBe(100);
    expect(() => selectBrokerExtras(options,[{id:5,qty:1},{id:5,qty:1}])).toThrow();
  });
  it('returns the five-digit saved number and zero balance without inventing provider payments', () => {
    const result=bookingResults({booking_number:'04067',status:'accepted',agent_collected_amount:600,payload:{customer:{firstname:'Test'},pickuplocationid:17,dropofflocationid:17,vehiclecategoryid:6},quote:{category:'Premium Compact',days:3,rental:500,estimated_total:600,selected_insurance:{total:100}}});
    expect(result.reservationref).toBe('04067');
    expect(result.reservationno).toBe(4067);
    expect(result.bookinginfo[0].balanceowing).toBe(0);
    expect(result.paymentinfo).toEqual([]);
  });
});
describe('ECR after-hours and one-way', () => {
  it('keeps every ECR charge owing to James Blond even if the request claims prepayment', () => {
    for (const body of [{}, {agentcollected:0}, {agentcollected:1,agentcollectedfees:['extras','after_hours']}]) {
      const money = collectedBalance(body,500,100,25,30,1600,'ECR');
      expect(money).toEqual({total:2255,collected:0,balance:2255});
      const result = bookingResults({booking_number:'40082',agent_collected_amount:money.collected,payload:{customer:{}},quote:{estimated_total:money.total}});
      expect(result.bookinginfo[0]).toMatchObject({agentcollected:0,totalpayments:0,balanceowing:2255});
    }
  });
  it('does not let a caller-supplied ECR identity change another broker’s collection terms', () => {
    expect(collectedBalance({agentcode:'ECR',agentcollected:1,agentcollectedfees:['extras','after_hours']},500,100,25,30,1600,'ZUZUCHE')).toEqual({total:2255,collected:2255,balance:0});
  });
  it('still validates ECR collection fields rather than accepting malformed requests', () => {
    expect(() => collectedBalance({agentcollected:'yes'},500,100,25,30,1600,'ECR')).toThrow('Invalid agentcollected');
    expect(() => collectedBalance({agentcollectedfees:['bond']},500,100,25,30,1600,'ECR')).toThrow('Invalid agent-collected fee type');
  });
  it('treats RCM "after hours needs approval" as available, not sold out', async () => {
    const { interpretRcmStep2 } = await import('../supabase/functions/_shared/rcm-availability');
    const reply = { status: 'OK', results: { availablecars: [{ vehiclecategory: 'Premium Compact', available: 2, availablemessage: 'Might be available - After hours pickup needs approval (Place a request)' }, { vehiclecategory: 'Premium Midsize', available: 0 }] } };
    expect(interpretRcmStep2(reply, 'Premium Compact').result).toBe('available');
    expect(interpretRcmStep2(reply, 'Premium Midsize').result).toBe('unavailable');
  });
  it('keeps the one-way fee owing when the broker collects rental and insurance', () => expect(collectedBalance({agentcollected:1},500,100,0,0,1600)).toEqual({total:2200,collected:600,balance:1600}));
  it('counts the one-way fee as prepaid only for Zuzuche bookings marked agent-collected', () => {
    expect(collectedBalance({agentcollected:1},300,72,20,0,1600,'Zuzuche')).toEqual({total:1992,collected:1972,balance:20});
    expect(collectedBalance({agentcollected:0},300,72,20,0,1600,'Zuzuche')).toEqual({total:1992,collected:0,balance:1992});
    expect(collectedBalance({agentcollected:1},300,72,20,0,1600,'Other')).toEqual({total:1992,collected:372,balance:1620});
    expect(collectedBalance({agentcollected:1},300,72,20,0,1600,'ECR')).toEqual({total:1992,collected:0,balance:1992});
  });
});
describe('broker bookings held in RCM only', () => {
  const row = {status:'booked',request_hash:'h1',rcm_reservationno:'18345',rcm_reservationref:'0361482CF5B86C5',agent_reference:'ZZC-1',agent_collected_amount:0,payload:{customer:{}},quote:{estimated_total:365}};
  it('answers the broker with RCM\'s booking number and reference, not one of ours', () => {
    const result = bookingResults(rcmBrokerBooking(row));
    expect(result.reservationno).toBe(18345);
    expect(result.reservationref).toBe('0361482CF5B86C5');
    expect(result.bookinginfo[0]).toMatchObject({reservationno:18345,reservationref:'0361482CF5B86C5',refno:'ZZC-1',balanceowing:365});
  });
  it('refuses to answer when RCM gave no booking number', () => {
    expect(() => bookingResults(rcmBrokerBooking({...row,rcm_reservationno:null}))).toThrow('Booking number missing');
  });
  it('replays only an identical finished request and never re-sends an unfinished one', () => {
    expect(brokerRepeat(row,'h1')).toBe('replay');
    expect(brokerRepeat(row,'h2')).toBe('conflict');
    expect(brokerRepeat({...row,status:'pending',rcm_reservationno:null},'h1')).toBe('in_progress');
    expect(brokerRepeat({...row,status:'unclear',rcm_reservationno:null},'h1')).toBe('in_progress');
  });
});
