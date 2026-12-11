// Vehicles (one chapter of levels each), their trunk shapes and the special items they bring.
(function () {
  'use strict';
  const CH = 12; // levels per vehicle
  const ALL = ['fragile', 'heavy', 'upright'];
  // need = total stars required to unlock (and the previous vehicle must be finished)
  const VEHICLES = [
    { id: 'hatch', en: 'Hatchback', tr: 'Hatchback', color: '#d93a32', body: 'hatch', theme: 'city', need: 0, cols: [3, 5], rows: [2, 3], items: [] },
    { id: 'sedan', en: 'Sedan', tr: 'Sedan', color: '#2f7fd8', body: 'sedan', theme: 'beach', need: 20, cols: [4, 7], rows: [2, 3], items: ['fragile'] },
    { id: 'suv', en: 'SUV', tr: 'Arazi Aracı', color: '#c9d3dc', body: 'suv', theme: 'forest', need: 42, cols: [4, 6], rows: [3, 4], wells: true, items: ['fragile', 'heavy'] },
    { id: 'pickup', en: 'Pickup', tr: 'Kamyonet', color: '#f2a81d', body: 'pickup', theme: 'desert', need: 64, cols: [5, 8], rows: [2, 3], wells: true, items: ALL },
    { id: 'van', en: 'Van', tr: 'Minibüs', color: '#8a4fd8', body: 'van', theme: 'snow', need: 86, cols: [4, 6], rows: [4, 5], items: ALL },
    { id: 'camper', en: 'Camper', tr: 'Karavan', color: '#20a3a8', body: 'camper', theme: 'camp', need: 108, cols: [5, 7], rows: [4, 5], spare: true, items: ALL },
    { id: 'truck', en: 'Truck', tr: 'Kamyon', color: '#e0603a', body: 'truck', theme: 'night', need: 130, cols: [6, 8], rows: [4, 6], wells: true, items: ALL }
  ];
  // space around the trunk grid in cells: top (open lid / cab), bottom (bumper), side (doors), m (body margin), r (corner radius)
  const BODY = {
    hatch: { top: 1.7, bot: 1.4, side: 0.95, m: 0.95, r: 0.55, lid: 'hatch', lidUp: 1.65 },
    sedan: { top: 1.9, bot: 1.4, side: 1.05, m: 1.05, r: 0.4, lid: 'hatch', lidUp: 0.95, cabin: true },
    suv: { top: 1.95, bot: 1.5, side: 0.95, m: 0.95, r: 0.3, lid: 'hatch', lidUp: 1.8, cladding: true },
    pickup: { top: 1.8, bot: 1.4, side: 0.8, m: 0.8, r: 0.25, lid: 'tarp', cabin: true },
    van: { top: 0.85, bot: 1.4, side: 1.55, m: 0.7, r: 0.35, lid: 'doors' },
    camper: { top: 1.0, bot: 1.4, side: 1.55, m: 0.7, r: 0.5, lid: 'doors', stripe: true, roofBox: true },
    truck: { top: 0.75, bot: 1.6, side: 0.7, m: 0.45, r: 0.12, lid: 'shutter', ribs: true }
  };
  const ITEM_COLOR = { fragile: '#8fd3ef', heavy: '#4b5563', upright: '#b7834a' };
  window.DATA = { CH, VEHICLES, BODY, ITEM_COLOR };
})();
