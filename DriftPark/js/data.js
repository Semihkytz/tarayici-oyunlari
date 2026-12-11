// Cars (bought with coins) and maps (10 levels each, unlocked by progress).
(function () {
  'use strict';
  // len/wid in world units; spd = top speed, acc = acceleration, grip/drift = lateral grip normal/sliding, steer = max wheel angle
  const CARS = [
    { id: 'compact', en: 'Compact', tr: 'Minik', price: 0, color: '#e8483f', shape: 'compact', len: 42, wid: 23, spd: 280, acc: 360, grip: 9, drift: 2.6, steer: 0.62 },
    { id: 'hatch', en: 'Hot Hatch', tr: 'Hot Hatch', price: 300, color: '#2f8fe0', shape: 'hatch', len: 45, wid: 24, spd: 310, acc: 420, grip: 9.5, drift: 2.3, steer: 0.62 },
    { id: 'coupe', en: 'Coupe', tr: 'Kupe', price: 800, color: '#ffc21a', shape: 'coupe', len: 48, wid: 24, spd: 340, acc: 470, grip: 10, drift: 2.1, steer: 0.6 },
    { id: 'muscle', en: 'Muscle', tr: 'Kas Araba', price: 1500, color: '#7b3fe4', shape: 'muscle', len: 52, wid: 26, spd: 370, acc: 540, grip: 8.5, drift: 1.6, steer: 0.56 },
    { id: 'rally', en: 'Rally', tr: 'Ralli', price: 2400, color: '#16b37e', shape: 'rally', len: 46, wid: 24, spd: 360, acc: 520, grip: 11.5, drift: 2.7, steer: 0.66 },
    { id: 'super', en: 'Supercar', tr: 'Süper Araba', price: 3600, color: '#ff6a1a', shape: 'super', len: 50, wid: 26, spd: 410, acc: 640, grip: 11, drift: 2.2, steer: 0.62 }
  ];
  // ground = inside the lot, out = around it, wall = barrier colour, line = paint, grip = surface grip multiplier
  const MAPS = [
    { id: 'city', en: 'City Lot', tr: 'Şehir Otoparkı', ground: '#5d646d', out: '#78bd5e', wall: '#b4bac2', line: '#f4f4ef', grip: 1, key: 0 },
    { id: 'beach', en: 'Beach', tr: 'Sahil', ground: '#7d8590', out: '#f0d79c', wall: '#f2eee4', line: '#ffffff', grip: 1, key: 2 },
    { id: 'desert', en: 'Desert', tr: 'Çöl', ground: '#8c7462', out: '#e6b36c', wall: '#c98f55', line: '#fff2c4', grip: 0.85, key: -2 },
    { id: 'snow', en: 'Snow Peak', tr: 'Karlı Tepe', ground: '#aebdcc', out: '#eef4fa', wall: '#ffffff', line: '#5b86b8', grip: 0.55, key: 3 },
    { id: 'harbor', en: 'Harbor', tr: 'Liman', ground: '#4e5862', out: '#2c79b3', wall: '#d24b3a', line: '#ffd23f', grip: 1, key: -4 },
    { id: 'night', en: 'Night City', tr: 'Gece Şehri', ground: '#2c3139', out: '#1d2a22', wall: '#5a6270', line: '#e9f1ff', grip: 1, key: 5 }
  ];
  const PER_MAP = 10;
  const PARKED = ['#d8dde3', '#3b4450', '#b8322b', '#2d64b8', '#f0f0f0', '#6f7c88', '#1f7a52', '#c9a227', '#7d4cc4', '#e07a2f'];
  window.DATA = { CARS, MAPS, PER_MAP, PARKED };
})();
