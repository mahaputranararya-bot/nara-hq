#!/bin/sh
# ./make.sh 02   → math check, then render video 02 (all files)
cd "$(dirname "$0")/../videos/$1"-* && python3 math_check.py && node ../../engine/build.js .
