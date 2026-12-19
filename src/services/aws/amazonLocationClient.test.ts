import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTransitCategory,
  formatShortPlaceTitle,
  mapGeoPlacesItemToCandidate,
  parseGeoPlacesSuggestResponse,
} from './amazonLocationClient';
import { buildLocationShareMessage } from '../mapping/shareLocationFormatter';

test('formatShortPlaceTitle builds concise Google-Maps-style name from ReverseGeocode item', () => {
  const title = formatShortPlaceTitle(
    {
      Title:
        'Cheda Complex, Charminar Chowk, Char Kaman-Lad Bazar, Charminar, Hyderabad 500002, India',
      Address: {
        Label:
          'Cheda Complex, Charminar Chowk, Char Kaman-Lad Bazar, Charminar, Hyderabad 500002, India',
        Building: 'Cheda Complex',
        Street: 'Charminar Chowk',
        SubDistrict: 'Char Kaman-Lad Bazar',
        District: 'Charminar',
        Locality: 'Hyderabad',
      },
    },
    'Selected Location'
  );
  assert.equal(title, 'Cheda Complex, Charminar Chowk');
});

test('formatShortPlaceTitle keeps distinct POI title and deduplicates repeated parts', () => {
  assert.equal(
    formatShortPlaceTitle(
      {
        Title: 'Charminar',
        Address: {
          Label: 'Charminar, Charminar Chowk, Hyderabad 500002, India',
          District: 'Charminar',
          Locality: 'Hyderabad',
        },
      },
      'Fallback'
    ),
    'Charminar'
  );

  assert.equal(
    formatShortPlaceTitle(
      {
        Title: 'Madhapur, Madhapur, Hyderabad',
        Address: {
          Label: 'Madhapur, Madhapur, Hyderabad',
          SubDistrict: 'Madhapur',
          District: 'Madhapur',
          Locality: 'Hyderabad',
        },
      },
      'Fallback'
    ),
    'Madhapur, Hyderabad'
  );
});

test('parseGeoPlacesSuggestResponse extracts coordinates and ignores entries without positions', () => {
  const results = parseGeoPlacesSuggestResponse(
    [
      {
        Title: 'Query only suggestion',
        SuggestResultItemType: 'Query',
      },
      {
        Title: 'Charminar',
        SuggestResultItemType: 'Place',
        Place: {
          PlaceId: 'place-1',
          Title: 'Charminar',
          Position: [78.47461, 17.36156],
          Address: { Label: 'Charminar, Charminar Chowk, Hyderabad 500002, India' },
          Categories: [{ Name: 'Historical Monument', Primary: true }],
        },
      },
    ],
    'Charmin'
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].label, 'Charminar');
  assert.equal(results[0].latitude, 17.36156);
  assert.equal(results[0].longitude, 78.47461);
  assert.equal(results[0].category, 'Historical Monument');
});

test('buildLocationShareMessage formats label, address, coordinates, and map URL', () => {
  const payload = buildLocationShareMessage({
    label: 'Charminar',
    address: 'Charminar Chowk, Hyderabad 500002',
    latitude: 17.36156,
    longitude: 78.47461,
  });

  assert.equal(payload.title, 'Charminar');
  assert.match(payload.message, /Shared Location: Charminar/);
  assert.match(payload.message, /Charminar Chowk, Hyderabad 500002/);
  assert.match(payload.message, /17\.361560, 78\.474610/);
  assert.match(payload.url, /mlat=17\.361560&mlon=78\.474610/);
});

test('classifyTransitCategory and mapGeoPlacesItemToCandidate label bus, metro, and rail stops', () => {
  assert.equal(
    classifyTransitCategory([{ Id: 'commuter_rail_station', Name: 'Commuter Rail Station' }]),
    'METRO'
  );
  assert.equal(
    classifyTransitCategory([{ Id: 'train_station', Name: 'Train Station' }]),
    'RAIL'
  );
  assert.equal(
    classifyTransitCategory([{ Id: 'bus_stop', Name: 'Bus Stop' }]),
    'BUS'
  );

  const mapped = mapGeoPlacesItemToCandidate(
    {
      PlaceId: 'metro-1',
      Title: 'Ameerpet Metro Station',
      Position: [78.44481, 17.43504],
      Distance: 274.4,
      Address: { Label: 'Ameerpet Metro Station, Hyderabad' },
      Categories: [{ Id: 'commuter_rail_station', Primary: true }],
    },
    'Transit Stop',
    'fallback-1'
  );
  assert.ok(mapped);
  assert.equal(mapped.category, 'Metro Station');
  assert.equal(mapped.distanceMeters, 274);
});
