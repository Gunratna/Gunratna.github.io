#!/bin/bash
# Puts page and engine together the way they are published. ./stage.sh FOLDER
O=${1:-/home/user/assistant-page}; rm -rf "$O"; mkdir -p "$O/evals"; cp -r page/. "$O"/; cp -r engine "$O"/engine; rm -rf "$O"/engine/{tools,README.md,package.json}; cp evals/results.json evals/rag_results.json "$O"/evals/; find "$O" -type f | wc -l; du -sh "$O"
