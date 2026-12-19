#!/bin/bash
node_modules/.bin/vite --host 127.0.0.1 --port 5192 >/tmp/vite.log 2>&1 &
pid=$!
trap 'kill "$pid"' EXIT
sleep 1
for suite in "$@";do node "tests/$suite.js" || exit 1;done
