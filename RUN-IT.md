# RUN IT YOURSELF

## Start the database
```bash
docker start nest-mongo        # already created, just start it
# first time only: docker run -d --name nest-mongo -p 27017:27017 mongo:7
```

## Start the service
```bash
cd /home/anointed/Desktop/nestjs-payouts
npm run dev                    # watch mode, restarts on save
```

## Prove the idempotency
```bash
# run this TWICE. look at "replayed" and at the id.
curl -s -X POST localhost:3000/payouts \
  -H 'content-type: application/json' \
  --data '{"merchantId":"netflix","amountMinor":1599,"currency":"usd"}'

# count what actually exists
docker exec nest-mongo mongosh payouts --quiet \
  --eval 'db.payouts.countDocuments({merchantId:"netflix"})'
```

## Clear it between runs
```bash
docker exec nest-mongo mongosh payouts --quiet --eval 'db.payouts.deleteMany({})'
```

## Stop everything
```bash
docker stop nest-mongo
```

---

# WHAT TO CHANGE YOURSELF, TO MAKE IT YOURS

Do not just read this code. Change it. Friday is hands on, so your fingers need
to have done it at least once.

1. **Add a `GET /payouts` that lists everything.** Controller method, then service
   method. Two small edits, and it proves you know where things go.
2. **Break it on purpose.** Delete `unique: true` from the schema, drop the
   collection, then fire the same request twice. You will get two payouts. Put it
   back. That is the demonstration of why the index is the lock and an if-check
   is not.
3. **Add a `reversed` status** and a `POST /payouts/:id/reverse`. Think about
   whether reversing should be idempotent too. It should.
4. **Add a second guard** that rejects any payout over a threshold, and see where
   it runs in the lifecycle relative to validation.

---

# THE THREE SENTENCES THIS SERVICE LETS YOU SAY

> "The ledger row is written before the money moves, and the unique index on the
> idempotency key is the lock. An if-check in application code cannot do that job,
> because under a race both requests pass the check before either one writes."

> "The provider reference is derived from the idempotency key, never random. If it
> is random, a retry arrives at the payment provider as a brand new transfer and
> the merchant is paid twice."

> "A correctly absorbed retry should look successful to the caller, not like an
> error. So it returns 200 with the original payout and a replayed flag, not a 409."
