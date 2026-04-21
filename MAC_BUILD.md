# Mac Build Guide (No GitHub)

This guide lets you build the macOS app locally and run it without GitHub.

## Requirements

- macOS
- Python 3.11+ installed
- Internet connection for first-time dependency install

## One-command build

From the project root:

```
bash scripts/build_macos_setup.sh
```

This will:

- Create a local virtual environment in `.venv` (if missing)
- Install dependencies
- Build `dist/BaseballScoreKeeper.app`

## Run the app

Open:

```
dist/BaseballScoreKeeper.app
```

If macOS blocks it, right-click the app and choose **Open**, then confirm.

## Troubleshooting

- If `python3` is missing: install Python from https://www.python.org/downloads/
- If you see a Gatekeeper warning: right-click -> Open.
- If build fails: re-run the setup script and share the last 30 lines of output.
