#!/bin/sh
# Optional. Pass the extracted Birmingham/ directory. Never bundle the user's
# rulebooks, source photographs or art in the open-source distribution.
set -eu
base=${1:?Supply an extracted Birmingham art directory}
mkdir -p art/brass
for name in stoke derby birmingham beer pottery cotton-goods wild-location wild-industry card-back; do
  convert "$base/large/$name.png" -quality 76 "art/brass/$name.webp"
done
convert "$base/large/board-night.jpeg" -quality 51 art/brass/board-night.webp
for file in "$base"/characters/*.png; do
  id=$(basename "$file" .png)
  convert "$file" -resize 268x -quality 74 "art/brass/portrait-$id.webp"
done
