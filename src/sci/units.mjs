// Unit conversion for the Science pack: "5 km in mi", "100 °F till °C", "3,5 kWh to MJ", "2 GiB i MB". Exact factors where they exist.
// "mil" is the Swedish mile (10 km), as Swedish users mean it; the English one is "mi".
const U = {};
const def = (cat, names, f, extra = {}) => { for (const n of names.split(' ')) U[n] = Object.assign({ cat, f, name: names.split(' ')[0] }, extra); };
// length (m)
def('length', 'm meter metre meters metres', 1); def('length', 'km kilometer kilometre', 1000); def('length', 'dm', 0.1); def('length', 'cm', 0.01); def('length', 'mm', 0.001);
def('length', 'µm um', 1e-6); def('length', 'nm', 1e-9); def('length', 'mil', 10000); def('length', 'mi mile miles', 1609.344); def('length', 'yd yard yards', 0.9144);
def('length', 'ft foot feet fot', 0.3048); def('length', 'in inch inches tum', 0.0254); def('length', 'nmi M sjömil', 1852); def('length', 'au AU', 149597870700); def('length', 'ly ljusår', 9460730472580800);
// mass (kg)
def('mass', 'kg', 1); def('mass', 'g gram', 0.001); def('mass', 'hg', 0.1); def('mass', 'mg', 1e-6); def('mass', 'µg ug', 1e-9); def('mass', 't ton tonne', 1000);
def('mass', 'lb lbs pound pounds', 0.45359237); def('mass', 'oz ounce', 0.028349523125); def('mass', 'st stone', 6.35029318);
// time (s)
def('time', 's sek sec second seconds sekund sekunder', 1); def('time', 'ms', 0.001); def('time', 'µs us', 1e-6); def('time', 'ns', 1e-9);
def('time', 'min minute minutes minut minuter', 60); def('time', 'h hour hours timme timmar', 3600); def('time', 'd day days dag dagar dygn', 86400);
def('time', 'wk week weeks vecka veckor', 604800); def('time', 'yr year years år', 31557600);
// speed (m/s)
def('speed', 'm/s', 1); def('speed', 'km/h kmh kph', 1 / 3.6); def('speed', 'mph', 0.44704); def('speed', 'kn knot knots knop', 1852 / 3600); def('speed', 'ft/s', 0.3048); def('speed', 'c', 299792458);
// area (m²)
def('area', 'm2 m² kvm', 1); def('area', 'km2 km²', 1e6); def('area', 'cm2 cm²', 1e-4); def('area', 'mm2 mm²', 1e-6); def('area', 'dm2 dm²', 0.01);
def('area', 'ha hektar', 1e4); def('area', 'a ar', 100); def('area', 'ft2 ft² sqft', 0.09290304); def('area', 'in2 in²', 0.00064516); def('area', 'acre acres', 4046.8564224);
// volume (m³)
def('volume', 'm3 m³', 1); def('volume', 'l L liter litre', 0.001); def('volume', 'dl dL', 1e-4); def('volume', 'cl cL', 1e-5); def('volume', 'ml mL', 1e-6);
def('volume', 'cm3 cm³ ccm', 1e-6); def('volume', 'dm3 dm³', 0.001); def('volume', 'gal gallon gallons', 0.003785411784); def('volume', 'qt quart', 0.000946352946);
def('volume', 'pt pint', 0.000473176473); def('volume', 'cup cups', 0.0002365882365); def('volume', 'floz fl-oz', 0.0000295735295625);
def('volume', 'msk tbsp', 15e-6); def('volume', 'tsk tsp', 5e-6); def('volume', 'krm', 1e-6);
// temperature (K), with offsets
const T = { C: [1, 273.15], F: [5 / 9, 273.15 - 32 * 5 / 9], K: [1, 0] };
def('temp', 'K kelvin', 1, { t: 'K' }); def('temp', '°C C celsius', 1, { t: 'C' }); def('temp', '°F F fahrenheit', 1, { t: 'F' });
// pressure (Pa)
def('pressure', 'Pa', 1); def('pressure', 'hPa', 100); def('pressure', 'kPa', 1000); def('pressure', 'MPa', 1e6); def('pressure', 'bar', 1e5); def('pressure', 'mbar', 100);
def('pressure', 'atm', 101325); def('pressure', 'psi', 6894.757293168); def('pressure', 'mmHg', 133.322387415); def('pressure', 'torr Torr', 101325 / 760);
// energy (J)
def('energy', 'J joule', 1); def('energy', 'kJ', 1e3); def('energy', 'MJ', 1e6); def('energy', 'GJ', 1e9); def('energy', 'cal', 4.184); def('energy', 'kcal', 4184);
def('energy', 'Wh', 3600); def('energy', 'kWh', 3.6e6); def('energy', 'MWh', 3.6e9); def('energy', 'eV', 1.602176634e-19); def('energy', 'BTU btu', 1055.05585262);
// power (W)
def('power', 'W watt', 1); def('power', 'kW', 1e3); def('power', 'MW', 1e6); def('power', 'GW', 1e9); def('power', 'hk', 735.49875); def('power', 'hp', 745.69987158227022);
// data (byte)
def('data', 'B byte bytes', 1); def('data', 'kB KB', 1e3); def('data', 'MB', 1e6); def('data', 'GB', 1e9); def('data', 'TB', 1e12);
def('data', 'KiB', 1024); def('data', 'MiB', 1024 ** 2); def('data', 'GiB', 1024 ** 3); def('data', 'TiB', 1024 ** 4);
def('data', 'bit bits', 1 / 8); def('data', 'kbit', 125); def('data', 'Mbit Mb', 125000); def('data', 'Gbit Gb', 1.25e8);
// angle (rad)
def('angle', 'rad', 1); def('angle', '° deg grader degrees', Math.PI / 180); def('angle', 'gon grad', Math.PI / 200); def('angle', 'varv turn turns rev', 2 * Math.PI);
// frequency (Hz)
def('freq', 'Hz', 1); def('freq', 'kHz', 1e3); def('freq', 'MHz', 1e6); def('freq', 'GHz', 1e9); def('freq', 'rpm varv/min', 1 / 60);

export const UNITS = U;
// a few units to convert to when the user gives none
export const COMMON = { length: ['m', 'km', 'cm', 'mi', 'ft', 'in'], mass: ['kg', 'g', 'lb', 'oz'], time: ['s', 'min', 'h', 'd'], speed: ['m/s', 'km/h', 'mph', 'kn'],
  area: ['m2', 'km2', 'ha', 'ft2'], volume: ['l', 'dl', 'ml', 'gal'], temp: ['°C', '°F', 'K'], pressure: ['Pa', 'kPa', 'bar', 'atm', 'psi'], energy: ['J', 'kJ', 'kcal', 'kWh'],
  power: ['W', 'kW', 'hk', 'hp'], data: ['B', 'kB', 'MB', 'GB', 'MiB'], angle: ['°', 'rad', 'varv'], freq: ['Hz', 'kHz', 'rpm'] };

export class UnitError extends Error {}
export function unit(s) {
  s = String(s || '').trim();
  if (U[s]) return U[s];
  const low = s.toLowerCase(), hits = [...new Set(Object.keys(U).filter(k => k.toLowerCase() === low).map(k => U[k]))];
  return hits.length === 1 ? hits[0] : null;          // "KM" is km; "mb" is refused (millibit? megabit? millibar?)
}
export const toBase = (v, u) => u.t ? (v * T[u.t][0] + T[u.t][1]) : v * u.f;
export const fromBase = (v, u) => u.t ? (v - T[u.t][1]) / T[u.t][0] : v / u.f;
export function convert(v, from, to) {
  const a = typeof from === 'string' ? unit(from) : from, b = typeof to === 'string' ? unit(to) : to;
  if (!a) throw new UnitError('unknown unit: ' + from); if (!b) throw new UnitError('unknown unit: ' + to);
  if (a.cat !== b.cat) throw new UnitError(`can't convert ${a.name} to ${b.name}`);
  return fromBase(toBase(v, a), b);
}

// "5,5 km/h to m/s" → { value, from, to } (to may be null). Decimal comma or point; spaces in thousands.
export function parse(q) {
  const s = String(q || '').trim();
  const m = /^(-?\d{1,3}(?:[  ]\d{3})+(?:[.,]\d+)?|-?\d*[.,]?\d+(?:[eE][+-]?\d+)?)\s*(.+?)(?:\s+(?:to|in|i|till|som|->|→|=)\s+(.+))?$/i.exec(s);
  if (!m) throw new UnitError('write e.g. "5 km in mi"');
  const value = Number(m[1].replace(/[  ]/g, '').replace(',', '.'));
  if (!Number.isFinite(value)) throw new UnitError('not a number');
  const from = m[2].trim(), to = m[3] ? m[3].trim() : null;
  if (!unit(from)) throw new UnitError('unknown unit: ' + from);
  if (to && !unit(to)) throw new UnitError('unknown unit: ' + to);
  return { value, from, to };
}
// The answer as rows [{ unit, value }]: the asked unit, or the category's common units.
export function answer(q) {
  const p = parse(q), a = unit(p.from);
  const targets = p.to ? [p.to] : COMMON[a.cat].filter(n => unit(n) !== a);
  return { value: p.value, from: p.from, cat: a.cat, rows: targets.map(n => ({ unit: n, value: convert(p.value, a, n) })) };
}
