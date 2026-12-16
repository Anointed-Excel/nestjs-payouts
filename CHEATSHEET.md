# FRIDAY CHEAT SHEET
`cat CHEATSHEET.md` when you need it.

---

## CLAUDE CODE, THE FOUR THAT MATTER IN AN INTERVIEW

```bash
claude -p "what shape is the mongo duplicate key error?"
```
**One-shot mode. Use this one.** It prints an answer and exits. It does NOT take over
your terminal, which matters when someone is watching your screen.

```bash
claude                      # full interactive session
@src/payouts/payouts.service.ts    # inside a session, point it at a file
Esc                         # interrupt it mid-answer. know this one.
/clear                      # wipe context between two unrelated tasks
```

**Narrate when you use it.** "I'll ask it for the duplicate key error shape, I always
forget whether it is `code` or `codeName`." That is an engineer using a tool. Silence
while you paste is not.

---

## THE COMMANDS YOU WILL ACTUALLY TYPE

```bash
# start the database
docker start nest-mongo

# run the service, watch mode
npm run dev

# run it against Atlas instead (single quotes, always)
MONGO_URL='mongodb+srv://...' PORT=3000 npm run start

# make a payout
curl -s -X POST localhost:3000/payouts -H 'content-type: application/json' \
  --data '{"merchantId":"netflix","amountMinor":1599,"currency":"usd"}'

# make a payout AND make the output readable
curl -s -X POST localhost:3000/payouts -H 'content-type: application/json' \
  --data '{"merchantId":"netflix","amountMinor":1599,"currency":"usd"}' \
  | python3 -m json.tool

# the whole demonstration, 18 vs 1
./prove-it.sh

# how many rows are really there
docker exec nest-mongo mongosh payouts --quiet \
  --eval 'db.payouts.countDocuments({})'

# wipe the collection between runs
docker exec nest-mongo mongosh payouts --quiet \
  --eval 'db.payouts.deleteMany({})'

# see the indexes, which is the proof the lock exists
docker exec nest-mongo mongosh payouts --quiet \
  --eval 'db.payouts.getIndexes()'
```

That last one is worth knowing. If they ask "how do you know the constraint is actually
there", you show them the index rather than claiming it.

---

## THE THREE THINGS THAT WILL BREAK, AND THE FIX

**1. `EADDRINUSE: address already in use :::3000`**

An earlier run is still holding the port. This WILL happen, you have started the server
a dozen times today.

```bash
lsof -ti:3000 | xargs -r kill
```

Then start it again. Say what you are doing out loud, it takes five seconds and it is
completely normal.

**2. `MongooseServerSelectionError` with `ECONNREFUSED 127.0.0.1:27017`**

Mongo is not running.

```bash
docker start nest-mongo
```

**3. JSON comes back as one unreadable line**

```bash
... | python3 -m json.tool
```

No `jq` on this machine. `python3 -m json.tool` does the same job and is always there.

---

## READING THE ERROR BEFORE YOU TOUCH ANYTHING

You did this today without noticing, and it is a graded skill. The error usually names
the cause.

| What it says | What it means |
|---|---|
| `bad auth : Authentication failed` | You reached the database. Username or password wrong. |
| `Could not connect to any servers ... IP that isn't whitelisted` | Network, not credentials. The address is blocked. |
| `ECONNREFUSED 127.0.0.1:27017` | Nothing is listening. Mongo is not running. |
| `E11000 duplicate key error` | **The unique index did its job.** This is success, not failure. |
| `EADDRINUSE` | Your own earlier process still has the port. |

**Say which one you are looking at before you start changing things.** "This is
authentication, not network, so the cluster is reachable and it is my credentials."
That sentence is worth more than the fix.

---

## IN A BROWSER IDE

- **`localhost:3000` will not work.** Use the forwarded URL the PORTS tab gives you.
- **`Ctrl+W` closes the browser tab**, not the editor tab.
- Nothing is installed that you assume is installed. Use the Atlas string, not Docker.

---
---

# WHAT TO SAY
### Find the heading, say the line. These are the actual words.

---

## WHEN THEY SAY "THE APP IS DEBITING TWICE"

> "First I would stop the bleeding. Find the duplicates in the ledger, refund them, and
> tell support what to say."

> "Then the real fix. A double debit means the operation ran twice and the second run was
> not recognised as a repeat."

> "In your case nobody taps a button, the charge is scheduled. So the thing retrying is my
> own infrastructure. A cron on three instances. A queue redelivering after a worker
> crashed before it acknowledged. A batch re-running after a deploy. None of those look
> like errors, and nobody is watching when they happen."

> "So the write has to carry a label saying which piece of work it is, and the database
> has to enforce that the label can only exist once."

> "Backoff is worth having too, but it reduces load. It does not prevent the double debit."

---

## WHEN THEY ASK HOW THE IDEMPOTENCY KEY WORKS

> "The key identifies the intent, not the attempt. Same intent, same key, at most one
> effect."

**Where is it stored**

> "On the row itself, in the database, with a unique index on it. That index is the lock.
> Not in memory, because I have more than one instance. Redis is fine as a fast pre-check
> in front, but the durable lock is the database."

**Tied to the request or the client**

> "Derived from the request by default. I hash the facts that define the intent: the user,
> the period, the amount. If the client generates a fresh random key per attempt, the retry
> looks brand new and you pay twice."

> "I honour a client-supplied Idempotency-Key header when it is there, because sometimes
> the caller genuinely wants two identical payouts to be separate. But the default has to
> be derived."

> "And the reference I send the provider is derived from that key too. If it is random, my
> retry is their new transfer and nothing on my side can catch it."

---

## WHEN THEY ASK WHY NOT JUST CHECK FIRST
### Ask this yourself if they do not. It is your strongest answer.

> "A check is worth having because it avoids pointless provider calls. But it is an
> optimisation, not a guarantee."

> "Two reasons. First it is the same race one level up: two workers both look, both see
> nothing, both pay."

> "Second, and this is the real one, my ledger only knows what I recorded. The failure case
> is exactly the one where the provider debited the card and the response was lost, so my
> row still says pending while the money has already moved. Checking it answers the wrong
> question."

> "You cannot read your way out of a distributed system. The gap is not in my knowledge,
> it is in the wire."

---

## WHEN THEY ASK ABOUT SCALING

> "The lock is in the database, not in application memory, so this design already scales
> sideways. I can run twenty instances and the unique index still holds. If I had put the
> check in the application, adding instances would make the bug more likely, not less."

> "Beyond that: keep the API fast and queue the provider call, because the ledger row is
> the commitment and the disbursement can be retried safely. Never SUM the whole ledger on
> a read, keep a cached balance and reconcile it. The ledger is append only, so it shards
> and archives cleanly."

---

## WHEN THEY ASK HOW YOU WOULD MONITOR IT

> "Four things. A reconcile job comparing each cached balance against the sum of its ledger
> rows, alerting on any drift, because drift is never acceptable."

> "Rows stuck in pending beyond a few minutes. Those are the ones caught between the row
> being written and the money moving, which is where a crash leaves things."

> "The rate of replayed responses. A spike means a client is retrying hard, which is an
> early warning that something upstream is timing out."

> "Provider failures by reason, not just a count, because insufficient float and invalid
> account need completely different responses."

> "And reconciliation never silently self-corrects. It records what it found and what it
> changed."

---

## WHEN THEY ASK ABOUT NESTJS VS EXPRESS

> "Nest is Express underneath, it uses it as the default platform, so the runtime and the
> request lifecycle are the same. What it adds is structure and a DI container."

> "Four things I actually feel. Dependency injection, so a service arrives through the
> constructor and I swap it in tests instead of mocking an import. Validation at the door
> through pipes, declared once globally. Guards, interceptors and exception filters as
> named stages. And modules, so the structure is enforced rather than a convention people
> drift from."

> "One thing worth knowing: guards run before pipes. Authorisation is decided before the
> body is even validated."

**On your own experience, say it plainly and move on**

> "I have shipped in Express, not Nest. I built a service in Nest this week so I am not
> talking from the docs. Most of what it adds is structure I was imposing by hand anyway."

---

## WHEN THEY ASK ABOUT GRAPHQL VS REST

> "GraphQL earns its place when one screen needs data from several places. The client asks
> for the shape it wants, gets it in one round trip, and you stop shipping a new endpoint
> every time the design changes. The schema is a typed contract."

> "What it costs: N+1 queries unless you batch, HTTP caching you now have to do yourself
> because every query is a POST to one URL, and queries deep enough to be expensive, so you
> need depth and complexity limits."

> "REST stays better where the surface is small and fixed, where you want ordinary HTTP
> caching, and for file uploads."

**Then the line for them**

> "For a product like yours I would reach for GraphQL on the read surface. But I would keep
> the money path as a small explicit set of mutations with idempotency keys. The write path
> that moves money is the one place I do not want flexibility."

---

## WHEN THEY ASK ABOUT AI TOOLS

> "For speed on shapes I already know, and I read everything before it ships. It is faster
> at typing than me, it is not more careful than me."

> "In products I have been more deliberate. On an HR platform I routed two models by what
> the call was worth: the cheap one for chat and drafting, the expensive one for resume
> screening, because those are high stakes and low frequency. If the API key is missing,
> every AI route returns 501 rather than silently degrading."

> "And the line I hold on my current contract: the model scores the evidence, the rules
> make the decision. A model rates a submission, but the code that releases money is
> deterministic and testable. I would not let a model decide a payout."

---

## WHILE YOU ARE CODING. SAY THESE OUT LOUD.

> "Let me put the unique constraint on first, because that is the actual lock."

> "I am deriving the key from the request rather than generating one, so a retry produces
> the same value."

> "I am inserting the row before the money moves, so a crash leaves a pending row rather
> than an untracked payment."

> "This is authentication, not network, so the cluster is reachable and it is my
> credentials."

> "Let me check what this is doing before I run it."

> "It gave me a try-catch around the whole block, I am narrowing it to just the insert."

**If you go quiet for more than a few seconds, say what you are thinking. Silence reads as
stuck.**

---

## WHEN YOU DO NOT KNOW SOMETHING

> "I have not done that. Here is how I would find out."

> "I know the shape of this but not the detail. Can I check the docs for a second?"

**Do not bluff. You got through round one partly by answering one of these honestly.**

---

## THE MEASUREMENT. USE IT.

> "I ran this. Twenty identical requests against a look-then-create version produced
> eighteen payouts. The same twenty against a unique index produced one, and nineteen
> absorbed replays."

---

## THE ONE SENTENCE

> **"An if-check is not a lock. My code is many instances, the database is one, so the
> database is the only thing that can refuse the second write."**

---

## WHEN THEY ASK ABOUT WEBHOOK DUPLICATES

> "Webhooks are delivered at-least-once, so the same event will arrive twice. That is
> normal, not a provider bug."

> "This one is inbound, so I do not derive the key. The provider already sends a stable
> event id that is identical across their own retries. Theirs is better than anything I
> could compute, because it is their notion of the same event."

> "I insert the event id with a unique index before I act on it. If the insert is refused
> it is a repeat, and I do nothing else."

**The detail most people miss**

> "I return 200 on a duplicate, not an error. If I answer 4xx the provider retries, and
> retries harder, and a retry storm is worse than the duplicate was."

**And the one that shows production experience**

> "I verify the signature first. An endpoint that writes to a ledger on an
> unauthenticated POST is a much bigger problem than double counting."

> "And I compute that signature over the raw body bytes, not the re-serialised object.
> JSON.stringify can reorder keys, and then the signature fails for no visible reason.
> That is the most common webhook bug there is."

**If the event references something you do not have**

> "I record it and stop. I do not create the payout from the webhook, because then anyone
> who can reach the endpoint can invent one."
