#!/usr/bin/env bash
# The README and website screenshots, made from the real product in one command:
#
#   scripts/publish/screenshots.sh
#
# It builds the image once, then runs the owner-review screenshot suites of the end-to-end
# harness (tests/e2e/run.sh with --project review and --project review-wizard) in English and
# Hebrew, each on its own fresh installation. From the pictures they leave it copies a curated
# set, desktop width, light theme, first screen only, into docs/images/screenshots/<name>-<en|he>.png
# and compresses each one to a 256-colour PNG.
#
#   E2E_BUNDLE=dir scripts/publish/screenshots.sh       # reuse a bundle from deploy/release/test-bundle.sh
#   SCREENSHOTS_FROM=test-results/screenshots scripts/publish/screenshots.sh
#                                                       # only pick and compress from the last run's results
#
# Needs Docker, Python 3 with Pillow and the workspace's node_modules (pnpm install).
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
dest=$root/docs/images/screenshots
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

results=${SCREENSHOTS_FROM:-}
if [[ -z $results ]]; then
  [[ -d $root/node_modules/@playwright/test ]] || (cd "$root" && pnpm install --frozen-lockfile)
  # Kept after the run (ignored by Git), so SCREENSHOTS_FROM can re-pick without a rerun.
  results=$root/test-results/screenshots
  rm -rf -- "$results"
  bundle=${E2E_BUNDLE:-}
  if [[ -z $bundle ]]; then
    bundle=$work/bundle
    echo "Building the image and a release bundle..."
    "$root/deploy/release/test-bundle.sh" "$root" "$root/installer" "$bundle" >/dev/null
  fi
  # The school pages need the journey's populated school; the wizard needs an unclaimed one.
  for project in review review-wizard; do
    echo "Running the $project screenshots in English and Hebrew..."
    E2E_BUNDLE=$bundle E2E_LOCALES='en he' E2E_RESULTS=$results/$project \
      E2E_ARGS="--project $project" "$root/tests/e2e/run.sh"
  done
fi

python3 - "$results" "$dest" <<'PY'
import sys
from pathlib import Path
from PIL import Image

results, dest = Path(sys.argv[1]), Path(sys.argv[2])
# README name -> picture the review suites write, under <project>/<locale>/review/.
pictures = {
    'home': 'review/home/light-desktop.png',
    'course': 'review/courses_slug/light-desktop.png',
    'lesson': 'review/learn_lessonId/light-desktop.png',
    'learner-dashboard': 'review/dashboard/light-desktop.png',
    'owner-courses': 'review/admin_courses/light-desktop.png',
    'course-editor': 'review/admin_courses_id/light-desktop.png',
    'payments': 'review/admin_payments/light-desktop.png',
    'wizard-payments': 'review-wizard/review/setup/5-payments-light-desktop.png',
}
dest.mkdir(parents=True, exist_ok=True)
missing = []
for name, source in pictures.items():
    # review.spec.ts writes review/<route>/, review-wizard.spec.ts review/setup/.
    project, rest = (source.split('/', 1) if source.startswith('review-wizard/') else ('review', source))
    for locale in ('en', 'he'):
        path = results / project / locale / rest
        if not path.is_file():
            missing.append(str(path))
            continue
        image = Image.open(path).convert('RGB')
        # The first screen, as a visitor sees it on arrival (the suites capture the whole page).
        image = image.crop((0, 0, image.width, min(image.height, 900)))
        # Dithering keeps gradients from banding into rings at 256 colours.
        image = image.quantize(colors=256, dither=Image.Dither.FLOYDSTEINBERG)
        out = dest / f'{name}-{locale}.png'
        image.save(out, optimize=True)
        print(f'{out.relative_to(dest.parent.parent.parent)}  {out.stat().st_size // 1024} KB')
if missing:
    sys.exit('Missing screenshots:\n  ' + '\n  '.join(missing))
PY
