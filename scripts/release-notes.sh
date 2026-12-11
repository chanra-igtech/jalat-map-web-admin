#!/usr/bin/env bash
# Release notes for a release tag, from the commit messages (feat:, fix:, chore: ...), grouped by type.
# CI (build-and-deploy.yml) publishes them as the tag's GitHub Release; run it locally to preview.
#
#   scripts/release-notes.sh v1.4.0          changes since the previous production tag (vX.Y.Z)
#   scripts/release-notes.sh v1.4.0-rc.2     since the previous -rc tag;  v1.4.0-dev.3: the previous -dev tag
#   scripts/release-notes.sh HEAD v1.3.0     preview: what the next release would contain since v1.3.0
set -euo pipefail

ref=${1:?usage: release-notes.sh <tag or commit> [<previous tag>]}
prev=${2:-}
git rev-parse -q --verify "$ref^{commit}" >/dev/null || { echo "release-notes.sh: unknown ref $ref" >&2; exit 1; }

if [[ -z "$prev" ]]; then
  case "$ref" in
    v*-dev.*) match=(--match 'v*-dev.*') ;;
    v*-rc.*)  match=(--match 'v*-rc.*') ;;
    *)        match=(--match 'v[0-9]*.[0-9]*.[0-9]*' --exclude '*-*') ;;
  esac
  prev=$(git describe --tags --abbrev=0 "${match[@]}" "$ref^" 2>/dev/null || true)
fi
range=${prev:+$prev..}$ref

repo_url=""
if [[ -n "${GITHUB_REPOSITORY:-}" ]]; then
  repo_url="${GITHUB_SERVER_URL:-https://github.com}/$GITHUB_REPOSITORY"
else
  origin=$(git remote get-url origin 2>/dev/null || true)
  repo_url=$(printf '%s' "$origin" | sed -E 's#^git@([^:]+):#https://\1/#; s#\.git$##')
fi

count=$(git rev-list --no-merges --count "$range")
if [[ -n "$prev" ]]; then
  echo "Changes since \`$prev\` ($count commits)."
else
  echo "First release ($count commits)."
fi
echo

# Commits marked breaking: "type!:" in the subject, or "BREAKING CHANGE" in the body.
breaking=$(git log --no-merges --format=%h -E --grep='BREAKING[ -]CHANGE' "$range" | tr '\n' ' ')

# One line per commit: short sha <TAB> subject. Plain awk, so it behaves the same on macOS and Linux.
git log --no-merges --format='%h%x09%s' "$range" | awk -F '\t' -v breaking=" $breaking " '
  function add(sec, line) { out[sec] = out[sec] line "\n" }
  {
    sha = $1; subj = $2
    gsub(/ *\[(skip ci|ci skip)\]/, "", subj)
    type = ""; scope = ""; bang = ""; desc = subj
    if (match(subj, /^[a-zA-Z]+(\([^)]*\))?!?: /)) {
      head = substr(subj, 1, RLENGTH - 2); desc = substr(subj, RLENGTH + 1)
      if (head ~ /!$/) { bang = "!"; head = substr(head, 1, length(head) - 1) }
      p = index(head, "(")
      if (p) { type = tolower(substr(head, 1, p - 1)); scope = substr(head, p + 1, length(head) - p - 1) }
      else type = tolower(head)
    }
    line = "- " (scope != "" ? "**" scope ":** " : "") desc " (" sha ")"
    if (bang != "" || index(breaking, " " sha " ")) add("breaking", line)
    if (type == "feat") add("feat", line)
    else if (type == "fix") add("fix", line)
    else if (type == "perf") add("perf", line)
    else if (type == "refactor") add("refactor", line)
    else if (type == "docs") add("docs", line)
    else if (type ~ /^(chore|build|ci|test|style|revert|deps)$/) add("chore", line)
    else add("other", line)
  }
  END {
    n = split("breaking feat fix perf refactor docs chore other", order, " ")
    title["breaking"] = "⚠️ Breaking changes"; title["feat"] = "Features"; title["fix"] = "Fixes"
    title["perf"] = "Performance"; title["refactor"] = "Refactoring"; title["docs"] = "Documentation"
    title["chore"] = "Maintenance"; title["other"] = "Other changes"
    for (i = 1; i <= n; i++) if (order[i] in out) printf "### %s\n\n%s\n", title[order[i]], out[order[i]]
  }'

if [[ -n "$prev" && "$repo_url" == https://* ]]; then
  echo "**Full changelog:** $repo_url/compare/$prev...$ref"
fi
