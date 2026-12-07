# Write timings to stdout too, so local runs and the admission log are comparable.
phase() {
  local label=$1 start=$SECONDS status=0
  shift
  "$@" || status=$?
  local row="| $label | $((SECONDS - start))s | $status |"
  echo "$row"
  if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
    echo "$row" >> "$GITHUB_STEP_SUMMARY"
  fi
  return "$status"
}
