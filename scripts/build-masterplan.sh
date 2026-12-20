#!/bin/sh
# 마스터플랜 엔진을 관리자 사이트가 쓰는 한 파일로 묶어요 (엔진 코드를 고치면 다시 실행하고 admin/public/masterplan.js 도 같이 올려요)
set -e
cd "$(dirname "$0")/.."
npx --yes esbuild@0.25 src/masterplan/browser.ts --bundle --format=iife --global-name=MP --target=es2020 --minify --outfile=admin/public/masterplan.js
