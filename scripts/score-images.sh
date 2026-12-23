#!/bin/sh
# Optional regeneration only. Checked-in WebP assets keep normal builds portable.
set -eu
mkdir -p src/inline
for file in public/ratings/UI_TTR_*.png public/ratings/UI_MSS_*.png; do
  name=$(basename "$file" .png)
  convert "$file" -strip -quality 95 "src/inline/$name.webp"
done
for file in public/jackets/*.webp; do
  convert "$file" -thumbnail 80x80 -strip -quality 68 "src/inline/$(basename "$file")"
done
