import { expect, test } from 'bun:test';
import { searchLocationDefault } from '../src/lib/search-location-default';
import { aucklandAirportCarSearchDefaults, aucklandCityCarSearchDefaults } from '../src/seo/auckland';

test('Auckland Airport car searches use airport branch 7 despite saved city preferences', () => {
  expect(searchLocationDefault('11', aucklandAirportCarSearchDefaults.defaultPickupLocation, aucklandAirportCarSearchDefaults.preferDefaultLocation)).toBe('7');
  expect(searchLocationDefault('1', aucklandAirportCarSearchDefaults.defaultDropoffLocation, aucklandAirportCarSearchDefaults.preferDefaultLocation)).toBe('7');
});

test('Auckland car quote forms select car category 1 rather than all categories', () => {
  expect(aucklandAirportCarSearchDefaults.defaultCarCategory).toBe('1');
  expect(aucklandCityCarSearchDefaults.defaultCarCategory).toBe('1');
});

test('Auckland city car searches use West Auckland branch 1 despite saved airport preferences', () => {
  expect(searchLocationDefault('7', aucklandCityCarSearchDefaults.defaultPickupLocation, aucklandCityCarSearchDefaults.preferDefaultLocation)).toBe('1');
  expect(searchLocationDefault('13', aucklandCityCarSearchDefaults.defaultDropoffLocation, aucklandCityCarSearchDefaults.preferDefaultLocation)).toBe('1');
});