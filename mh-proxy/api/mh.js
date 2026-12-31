// Runs in Mumbai (bom1) so the MH portal sees an Indian IP. Only proxies the public booking-status call.
// One call fetches every park and date concurrently: memory is billed for wall time, so 18 separate calls cost far more.
const BASE = "https://safaribooking.mahaforest.gov.in";

async function page(park, vehicle, date) {
  const r = await fetch(`${BASE}/Home/viewList/${park}/${vehicle}/${date}/R`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
      Referer: BASE + "/",
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130 Safari/537.36",
    },
    body: new URLSearchParams({ cmbSanctuary: park, cmbVehicle: vehicle, txtDateBooking: date, booking_type: "R" }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw new Error(`portal HTTP ${r.status}`);
  return r.text();
}

// ?parks=1-1,2-4&dates=2027-01-01,2027-01-06 -> {"1-1|2027-01-01": "<portal body>" | null if that page failed}
export async function GET(request) {
  const token = process.env.PROXY_TOKEN;
  if (!token || request.headers.get("authorization") !== `Bearer ${token}`) return new Response("forbidden", { status: 403 });
  const q = new URL(request.url).searchParams;
  const parks = (q.get("parks") ?? "").split(","), dates = (q.get("dates") ?? "").split(",");
  if (parks.length > 3 || dates.length > 7 || !parks.every((p) => /^\d{1,3}-\d{1,3}$/.test(p)) || !dates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
    return new Response("bad params", { status: 400 });
  const entries = await Promise.all(parks.flatMap((p) => dates.map(async (d) => {
    try {
      return [`${p}|${d}`, await page(...p.split("-"), d)];
    } catch (e) {
      console.error(p, d, String(e));
      return [`${p}|${d}`, null];
    }
  })));
  return Response.json(Object.fromEntries(entries));
}
