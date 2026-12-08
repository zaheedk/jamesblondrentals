import { expect, test } from 'bun:test';
import { orderBookingCategories } from '../src/lib/booking-category-display';
import { BOOKING_CATEGORY_ORDER } from '../src/lib/booking-category-order';

test('all 45 supplied categories retain the screenshot sequence including the first truck', () => {
  const supplied = BOOKING_CATEGORY_ORDER.map((name, i) => ({ id: String(i), name: i === 24 ? '2 Ton 10m3 Tail Lift Manual' : name }));
  expect(supplied).toHaveLength(45);
  expect(orderBookingCategories([...supplied].reverse()).map(c => c.name)).toEqual(supplied.map(c => c.name));
});
test('configured category display order is used within its category type', () => {
  const categories = [{id:'a',name:'Premium Compact'}, {id:'b',name:'Premium SUV'}];
  expect(orderBookingCategories(categories, [{category_id:'a',type_id:'car',sort_order:'20'}, {category_id:'b',type_id:'car',sort_order:'2'}], [{id:'car',name:'Car',sort_order:'1'}]).map(c=>c.id)).toEqual(['b','a']);
});
test('configured category type order precedes category order', () => {
  expect(orderBookingCategories([{id:'a',name:'Premium Compact'}, {id:'b',name:'2 Ton Tipper'}], [{category_id:'a',type_id:'car',sort_order:''}, {category_id:'b',type_id:'truck',sort_order:''}], [{id:'car',name:'Car',sort_order:'2'}, {id:'truck',name:'Truck',sort_order:'1'}]).map(c=>c.id)).toEqual(['b','a']);
});
test('spacing and cubic-metre spelling do not change supplied truck order', () => {
  expect(orderBookingCategories([{id:'a',name:'2 Ton Box (9m³ - 12m³)'}, {id:'b',name:'2 Ton Box (9m3)'}]).map(c=>c.id)).toEqual(['b','a']);
});
