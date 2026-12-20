#!/usr/bin/env bash
set -euo pipefail

api="${API_URL:-http://localhost:3000}"
provider="${PROVIDER_URL:-http://localhost:4001}"
key="smoke-$(date +%s)-$RANDOM"

echo "Card 4242… turned into a token by the payment provider"
token=$(curl -fsS -X POST "$provider/tokens" -H 'Content-Type: application/json' \
  -d '{"number":"4242424242424242","expMonth":12,"expYear":2030,"cvc":"123"}' |
  sed -E 's/.*"id":"([^"]+)".*/\1/')

echo "5 € tip paid with $token"
tip_id=$(curl -fsS -X POST "$api/api/v1/public/restaurants/le-bistrot/tips" \
  -H 'Content-Type: application/json' -H "Idempotency-Key: $key" \
  -d "{\"amountCents\":500,\"paymentMethod\":\"$token\"}" |
  sed -E 's/.*"tipId":"([^"]+)".*/\1/')

for second in $(seq 1 20); do
  status=$(curl -fsS "$api/api/v1/public/tips/$tip_id" | sed -E 's/.*"status":"([^"]+)".*/\1/')
  echo "  after ${second} s: $status"
  if [ "$status" = "succeeded" ]; then echo "OK"; exit 0; fi
  if [ "$status" = "failed" ]; then echo "FAILED: the tip was declined"; exit 1; fi
  sleep 1
done
echo "FAILED: still pending after 20 s"
exit 1
