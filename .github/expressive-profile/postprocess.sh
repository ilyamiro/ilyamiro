#!/bin/sh
# Run after the renderer: adds the animated Pusheen living-room card at the bottom,
# drops the credit badge, tightens spacing, and injects the animated pour-over coffee
# kettle & cup scene into the hero SVGs.
set -e
sed -i '/metawka.github.io/d' README.md
rm -f assets/credit-*.svg
sed -i '$i <picture><source media="(prefers-color-scheme: dark)" srcset="assets/pusheen-dark.webp"><img src="assets/pusheen-light.webp" width="100%" alt="Pusheen living in this README"></picture>' README.md
sed -i '/^$/d' README.md
node .github/expressive-profile/inject-coffee.mjs
