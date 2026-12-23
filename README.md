# Idempotent payouts, in NestJS

A payout service that cannot pay a merchant twice, even when twenty identical requests
arrive in the same millisecond.

This is a small service built to demonstrate one decision properly, rather than a large
one that demonstrates nothing. The decision is where the idempotency lock lives.

---

## The problem

A payout request times out. The caller does not know whether the payment went through, so
it retries. That is correct behaviour on the caller's part and there is nothing you can
do to stop it.

If the server treats the retry as a new instruction, the merchant is paid twice.

**A merchant paid twice is worse than a customer charged twice.** A customer refund is
your own money moving back. A merchant clawback is asking a third party to return funds
they already consider theirs, and they may simply refuse.

I have been on the wrong side of this once, in production, on a live rewards platform. It
surfaced in the ledger rather than in an error log, which is its own lesson about where
you look. This repository is that fix, written properly.

---

## The decision: the database is the lock, not your code

The obvious implementation is to check first:

```ts
const existing = await db.payouts.findOne({ idempotencyKey })
if (existing) return existing          // looks correct
await db.payouts.create({ ... })       // is not correct
await provider.pay(...)
```

**This is wrong and it is wrong in a way that passes code review**, because the race is
invisible until it is concurrent. Two requests arrive together. Both run `findOne`. Both
get null, because neither has written yet. Both proceed. Both pay.

A check and a write that are not atomic are not a lock.

The fix is to let the only component that can actually serialise writes do the job:

```ts
@Prop({ required: true, unique: true, index: true })
idempotencyKey: string;
```

Now the second insert fails with Mongo error `11000`, and the service treats that error
not as a failure but as the answer: this payout already exists, return it, do not pay
again.

```ts
if (err?.code === 11000) {
  const existing = await this.payoutModel.findOne({ idempotencyKey }).exec()
  if (existing) return { payout: existing, replayed: true }
}
```

A correctly absorbed retry should look successful to the caller. It is not an error. The
caller did nothing wrong.

---

## Prove it, do not take my word for it

`prove-it.sh` runs the same race twice against a real server and a real Mongo, once with
the unique index dropped and once with it restored. Twenty concurrent requests each time,
issued together from one event loop so it is a genuine race rather than a loop.

```bash
./prove-it.sh
```

```
=== A. THE IF-CHECK, unique index dropped ===
  ROWS IN DATABASE -> 14

=== B. THE UNIQUE INDEX restored ===
  ROWS IN DATABASE -> 1
```

Fourteen payouts where there should have been one. That is what the if-check buys you
under concurrency, and it is why "we check before inserting" is not an answer.

---

## Three more decisions worth the words

### The key is derived, not trusted

If the client generates a fresh random key per attempt, every retry looks like a new
payout and the lock protects nothing. The key must be a function of **what is being
paid**, so the same intent always produces the same key:

```ts
const material = `${dto.merchantId}:${dto.amountMinor}:${dto.currency.toUpperCase()}`
return createHash("sha256").update(material).digest("hex")
```

A client-supplied `Idempotency-Key` header is still honoured when present, because a
caller may legitimately want two identical payouts to be distinct. The default is safe;
the override is deliberate.

The provider reference is derived from the same key, so a retry reaches the payment
provider as the same transfer rather than a new one. The guarantee has to survive the
boundary of your own system to be worth anything.

### Outbound and inbound need different keys

This is the part I had not seen written down anywhere, so it is in the code as a comment
too.

- **Outbound**, where I initiate the work: I **derive** the key, because I cannot trust
  the caller to send a stable one.
- **Inbound**, where a provider calls my webhook: I use **their** event id. The provider
  already sends an id that is identical across their own retries, and their notion of
  "the same event" is better than anything I could compute from the payload.

Same pattern, opposite source of truth.

### The row is written before the money moves

```
1. insert the payout row      <- the unique index refuses a duplicate here
2. call the payment provider  <- only now does money move
```

If the process dies between the two, the row survives as `pending` and a retry is absorbed
by the index rather than paying again. Writing the row second would invert the guarantee.

Money is stored as an integer in the smallest unit. Never a float. `amountMinor: 1299`,
not `12.99`.

---

## Running it

```bash
npm install
docker run -d --name nest-mongo -p 27017:27017 mongo
npm run build && npm run prod
```

```bash
curl -X POST localhost:3000/payouts \
  -H 'content-type: application/json' \
  -H 'x-api-key: dev' \
  -d '{"merchantId":"disney","amountMinor":1299,"currency":"usd"}'
```

Send it twice. The same `id` and `providerReference` come back, with `replayed: true` on
the second, and exactly one row exists in Mongo.

Full commands and exercises are in `RUN-IT.md`.

---

## What is here

| | |
|---|---|
| `src/payouts/` | The outbound case. Derived key, unique index, pay after write |
| `src/webhooks/` | The inbound case. Provider's event id as the key, raw event stored before it is acted on |
| `prove-it.sh` | The race, with and without the index |
| `NEST-IN-PLAIN-ENGLISH.md` | Every Nest primitive mapped to its Express equivalent |
| `RUN-IT.md` | Commands and four exercises |

Built with NestJS, Mongoose and MongoDB. Validation through a global `ValidationPipe` with
a DTO that rejects floats and strips unknown fields. Requests are guarded by an API key,
webhooks by a signature check.

---

## A note on scope

This is deliberately one idea, finished, rather than a platform. There is no auth system,
no user model and no dashboard, because none of those would make the point any better.

If you want the same guarantee as a reusable package for Express or any Node HTTP API,
I extracted it into [`idempotency-kit`](https://github.com/Anointed-Excel/idempotency-kit):
zero runtime dependencies, with in-memory, Redis and Postgres stores.
