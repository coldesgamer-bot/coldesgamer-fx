// Runs once a day (Vercel cron, 12:00 AM India time): refreshes every creator's AND reviewer's
// name, photo and subscribers in your database.
// Needs Vercel env vars: SUPABASE_URL, SUPABASE_SERVICE_KEY, YT_API_KEY  (CRON_SECRET is optional)
module.exports = async (req, res) => {
  try {
    const secret = process.env.CRON_SECRET;
    if (secret && req.headers.authorization !== 'Bearer ' + secret) return res.status(401).json({ error: 'unauthorized' });
    const url = process.env.SUPABASE_URL, sk = process.env.SUPABASE_SERVICE_KEY, yt = process.env.YT_API_KEY;
    if (!url || !sk || !yt) return res.status(200).json({ error: 'Set SUPABASE_URL, SUPABASE_SERVICE_KEY and YT_API_KEY in Vercel' });
    const H = { apikey: sk, 'Content-Type': 'application/json' };
    if (sk.indexOf('sb_') !== 0) H.Authorization = 'Bearer ' + sk;
    const r = await fetch(url + '/rest/v1/site?id=eq.1&select=data', { headers: H });
    const data = ((await r.json())[0] || {}).data;
    if (!data) return res.status(200).json({ updated: 0 });
    const CL = data.CL || [], RV = data.RV || [];
    const ids = Array.from(new Set(CL.concat(RV).map((c) => c.cid).filter(Boolean)));
    if (!ids.length) return res.status(200).json({ updated: 0 });
    const map = {};
    for (let i = 0; i < ids.length; i += 50) {
      const y = await (await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,brandingSettings&maxResults=50&key=' + yt + '&id=' + ids.slice(i, i + 50).join(','))).json();
      (y.items || []).forEach((it) => { map[it.id] = it; });
    }
    let n = 0;
    CL.forEach((c) => {
      const it = map[c.cid]; if (!it) return;
      const sn = it.snippet || {}, st = it.statistics || {}, p = sn.thumbnails || {};
      if (!st.hiddenSubscriberCount) c.s = +st.subscriberCount || 0;
      if (sn.title) c.n = sn.title;
      if (sn.customUrl) c.h = sn.customUrl.replace(/^@/, '');
      const pic = (p.medium || p.default || {}).url; if (pic) c.pic = pic;
      const bu = ((it.brandingSettings || {}).image || {}).bannerExternalUrl; c.ban = bu ? (bu.indexOf('=') < 0 ? bu + '=w1280-fcrop64=1,32b75a57cd48a5a8-k-c0xffffffff-no-nd-rj' : bu) : '';
      c.t = 'auto-updated'; n++;
    });
    RV.forEach((c) => {
      const it = map[c.cid]; if (!it) return;
      const sn = it.snippet || {}, p = sn.thumbnails || {};
      if (sn.title) c.n = sn.title;
      if (sn.customUrl) c.h = sn.customUrl.replace(/^@/, '');
      const pic = (p.medium || p.default || {}).url; if (pic) c.pic = pic;
      n++;
    });
    await fetch(url + '/rest/v1/site?id=eq.1', { method: 'PATCH', headers: Object.assign({ Prefer: 'return=minimal' }, H), body: JSON.stringify({ data, updated_at: new Date().toISOString() }) });
    res.status(200).json({ updated: n });
  } catch (e) { res.status(200).json({ error: 'failed' }); }
};
