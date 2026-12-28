// 台北落地窗：中央氣象署天氣中繼站（內湖）
// 授權碼放在 Cloudflare 的密鑰 CWA_KEY，不寫在這裡。
const HOME = { lat: 25.08, lon: 121.59 };
const BASE = 'https://opendata.cwa.gov.tw/api/v1/rest/datastore/';
let cache = null;

const num = v => {
  if (v === 'T') return 0;                       // 雨跡
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > -90 ? n : null; // -99 代表缺值
};
const text = v => (typeof v === 'string' && v && !v.startsWith('-9') ? v : null);
const pick = (o, ...keys) => { for (const k of keys) if (o && o[k] !== undefined) return o[k]; };

async function get(id, key, params = {}) {
  const url = BASE + id + '?' + new URLSearchParams({ format: 'JSON', ...params });
  const r = await fetch(url, { headers: { Authorization: key } });
  if (!r.ok) throw new Error(r.status === 401 ? '授權碼不正確' : '氣象署回應 ' + r.status);
  return (await r.json()).records;
}

// 依距離由近到遠排列測站
function nearest(records) {
  return (records.Station || []).map(s => {
    const list = s.GeoInfo?.Coordinates || [];
    const c = list.find(x => x.CoordinateName === 'WGS84') || list[0] || {};
    const km = Math.hypot((c.StationLatitude - HOME.lat) * 111, (c.StationLongitude - HOME.lon) * 101);
    return { s, km };
  }).filter(x => Number.isFinite(x.km) && x.km < 15).sort((a, b) => a.km - b.km);
}

async function observation(key) {
  const list = nearest(await get('O-A0001-001', key));
  const hit = list.find(x => num(x.s.WeatherElement?.AirTemperature) !== null);
  if (!hit) throw new Error('附近測站沒有資料');
  const e = hit.s.WeatherElement;
  return {
    station: hit.s.StationName, km: Math.round(hit.km * 10) / 10, time: hit.s.ObsTime?.DateTime,
    temp: num(e.AirTemperature), humidity: num(e.RelativeHumidity),
    wind: num(e.WindSpeed), gust: num(e.GustInfo?.PeakGustSpeed), weather: text(e.Weather),
  };
}

async function rain(key) {
  const list = nearest(await get('O-A0002-001', key));
  const hit = list.find(x => num(x.s.RainfallElement?.Past1hr?.Precipitation) !== null);
  if (!hit) throw new Error('附近雨量站沒有資料');
  const e = hit.s.RainfallElement;
  const mm = name => Math.max(0, num(e[name]?.Precipitation) ?? 0);
  return {
    station: hit.s.StationName, km: Math.round(hit.km * 10) / 10, time: hit.s.ObsTime?.DateTime,
    m10: mm('Past10Min'), h1: mm('Past1hr'), h3: mm('Past3hr'), h24: mm('Past24hr'),
  };
}

async function forecast(key) {
  const rec = await get('F-D0047-061', key, { LocationName: '內湖區' });
  const group = (pick(rec, 'Locations', 'locations') || [])[0];
  const places = pick(group, 'Location', 'location') || [];
  const place = places.find(p => pick(p, 'LocationName', 'locationName') === '內湖區');
  if (!place) throw new Error('找不到內湖區預報');
  const now = Date.now();
  const current = name => {
    const el = (pick(place, 'WeatherElement', 'weatherElement') || [])
      .find(x => String(pick(x, 'ElementName', 'elementName')).includes(name));
    const times = pick(el, 'Time', 'time') || [];
    const t = times.find(x => Date.parse(pick(x, 'EndTime', 'endTime') || '') > now) || times[0];
    return (pick(t, 'ElementValue', 'elementValue') || [])[0] || {};
  };
  const wx = current('天氣現象');
  return {
    weather: text(wx.Weather ?? wx.value), code: num(wx.WeatherCode),
    rainChance: num(current('降雨機率').ProbabilityOfPrecipitation),
  };
}

async function warnings(key) {
  const rec = await get('W-C0033-001', key, { locationName: '臺北市' });
  const hazards = rec.location?.[0]?.hazardConditions?.hazards || [];
  return hazards.map(h => (h.info?.phenomena || '') + (h.info?.significance || '')).filter(Boolean);
}

export default {
  async fetch(request, env) {
    const headers = {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    };
    const reply = (body, status = 200) => new Response(JSON.stringify(body, null, 1), { status, headers });
    const key = (env.CWA_KEY || '').trim();
    if (!key) return reply({ ok: false, error: '還沒有設定密鑰 CWA_KEY' }, 503);
    if (cache && Date.now() - cache.at < 5 * 60 * 1000) return reply(cache);

    const tasks = { obs: observation, rain, forecast, warnings };
    const out = { ok: false, at: Date.now(), errors: {} };
    await Promise.all(Object.entries(tasks).map(async ([name, task]) => {
      try { out[name] = await task(key); }
      catch (e) { out.errors[name] = String(e.message || e); }
    }));
    out.ok = Boolean(out.obs);
    if (out.ok && !Object.keys(out.errors).length) cache = out;
    return reply(out, out.ok ? 200 : 502);
  },
};
