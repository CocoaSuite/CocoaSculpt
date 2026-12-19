#!/bin/bash
node_modules/.bin/vite preview --host 127.0.0.1 --port 5193 >/tmp/vite.log 2>&1 &
pid=$!
trap 'kill "$pid"' EXIT
sleep 1
node tests/"$1".js
