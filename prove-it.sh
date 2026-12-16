#!/usr/bin/env bash
# THE DEMONSTRATION. Run this, watch the two numbers, and you will never forget it.
# Needs: docker start nest-mongo, and the service NOT already running on 3000.
cd "$(dirname "$0")"
MONGO_URL="mongodb://127.0.0.1:27017/payouts" PORT=3000 node dist/main.js > /tmp/prove.log 2>&1 &
SRV=$!; sleep 6

echo "=== A. THE IF-CHECK, unique index dropped ==="
docker exec nest-mongo mongosh payouts --quiet --eval 'db.payouts.deleteMany({}); try{db.payouts.dropIndex("idempotencyKey_1")}catch(e){}' >/dev/null
node race.mjs payouts/unsafe hulu 20
echo -n "  ROWS IN DATABASE -> "
docker exec nest-mongo mongosh payouts --quiet --eval 'db.payouts.countDocuments({merchantId:"hulu"})'

echo; echo "=== B. THE UNIQUE INDEX restored ==="
docker exec nest-mongo mongosh payouts --quiet --eval 'db.payouts.deleteMany({}); db.payouts.createIndex({idempotencyKey:1},{unique:true})' >/dev/null
node race.mjs payouts disney 20
echo -n "  ROWS IN DATABASE -> "
docker exec nest-mongo mongosh payouts --quiet --eval 'db.payouts.countDocuments({merchantId:"disney"})'
kill $SRV
