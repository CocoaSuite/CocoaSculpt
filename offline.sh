#!/bin/bash
temp=$(mktemp -d)
cp -r dist "$temp/CocoaSculpt"
python3 -m http.server 5193 --bind 127.0.0.1 --directory "$temp" >/dev/null 2>&1 &
pid=$!
trap 'kill "$pid"; rm -r "$temp"' EXIT
sleep 1
node tests/offline.js
