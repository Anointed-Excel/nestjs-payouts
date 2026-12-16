const [,, path, merchant, n] = process.argv;
const N = Number(n || 20);
const body = JSON.stringify({ merchantId: merchant, amountMinor: 1299, currency: "usd" });

// Promise.all issues all N at once from a single event loop: a real race.
const results = await Promise.all(
  Array.from({ length: N }, () =>
    fetch(`http://localhost:3000/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    }).then(r => r.json()).catch(e => ({ error: String(e) }))
  )
);
const created  = results.filter(r => r.replayed === false).length;
const absorbed = results.filter(r => r.replayed === true).length;
const errored  = results.filter(r => r.error || r.statusCode >= 400).length;
console.log(`  created : ${created}`);
console.log(`  absorbed: ${absorbed}`);
console.log(`  errored : ${errored}`);
