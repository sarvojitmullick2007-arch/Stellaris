// One site's local calendar day. Use the provider's date boundary rather
// than the browser's, since a planned session may be in another timezone.
export function dailyWeather(data, day) {
  const { hourly, hourly_units: units } = data;
  if (units?.visibility !== 'm' || units.cloud_cover !== '%' || units.relative_humidity_2m !== '%'
      || !Array.isArray(hourly?.time) || hourly.time.length !== 24) {
    throw new Error('Incomplete hourly weather or unexpected units.');
  }
  const date = day || hourly.time[0]?.slice(0, 10);
  if (!date || hourly.time.some((stamp, i) => stamp !== date + 'T' + String(i).padStart(2, '0') + ':00')) {
    throw new Error('Weather dates do not match the requested day.');
  }
  function mean(field, limit = Infinity) {
    const values = hourly[field];
    if (!Array.isArray(values) || values.length !== 24 ||
        values.some(v => !Number.isFinite(v) || v < 0 || v > limit)) {
      throw new Error('A complete day of weather is unavailable.');
    }
    return values.reduce((total, v) => total + v, 0) / values.length;
  }
  return {
    date,
    weather: {
      cloudcover: mean('cloud_cover', 100),
      visibility: mean('visibility') / 1000,
      humidity: mean('relative_humidity_2m', 100),
    },
  };
}

export async function getSiteWeather(latitude, longitude, day, signal) {
  const params = new URLSearchParams({
    latitude: Number(latitude).toFixed(2),
    longitude: Number(longitude).toFixed(2),
    timezone: 'auto',
    hourly: 'cloud_cover,visibility,relative_humidity_2m',
    ...(day ? { start_date: day, end_date: day } : { forecast_days: '1' }),
  });
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
    signal, referrerPolicy: 'no-referrer', credentials: 'omit',
  });
  if (!response.ok) throw new Error('Weather is unavailable for this date and site.');
  return dailyWeather(await response.json(), day);
}
