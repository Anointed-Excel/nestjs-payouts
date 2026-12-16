#!/usr/bin/env bash
# Fire N identical requests AT THE SAME TIME and count what the database ended up with.
# This is the proof. One request proves nothing: a race needs concurrency.
N=${1:-20}
PORT=${PORT:-3000}
BODY='{"merchantId":"netflix","amountMinor":1599,"currency":"usd"}'

echo "clearing..."
docker exec nest-mongo mongosh payouts --quiet --eval 'db.payouts.deleteMany({})' >/dev/null

echo "firing $N requests in parallel..."
for i in $(seq 1 "$N"); do
  curl -s -X POST "localhost:$PORT/payouts" -H 'content-type: application/json' --data "$BODY" &
done > /tmp/race-out.txt
wait

echo
echo "created (replayed=false): $(grep -o '"replayed":false' /tmp/race-out.txt | wc -l)"
echo "absorbed (replayed=true): $(grep -o '"replayed":true'  /tmp/race-out.txt | wc -l)"
echo -n "ROWS ACTUALLY IN THE DATABASE: "
docker exec nest-mongo mongosh payouts --quiet --eval 'db.payouts.countDocuments({merchantId:"netflix"})'
