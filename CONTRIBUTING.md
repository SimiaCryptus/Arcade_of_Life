# Contributing to The Arcade of Life

Thank you for your interest in contributing! Whether you are a seasoned developer, a student making your first pull request, or a player sharing an idea or bug report, you are very welcome here.

## Non-Code Contributions

You don't need to write code to help improve the game:

- **Report a bug** by opening a GitHub Issue with what you expected and what happened.
- **Suggest a feature, pattern, or level idea** in an issue.
- **Improve documentation** — clearer explanations and typo fixes are always appreciated.

## Making a Code Change

1. **Fork** this repository on GitHub and clone your fork locally:
   ```bash
   git clone https://github.com/<your-username>/Arcade_of_Life.git
   cd Arcade_of_Life
   ```
2. **Run setup** (requires Node.js 20+):
   ```bash
   ./setup
   ```
3. **Create a branch** for your change:
   ```bash
   git checkout -b my-tweak
   ```
4. **Run the game locally** while you edit:
   ```bash
   ./serve
   ```
   Open http://localhost:8080 in your browser.
5. **Run the quality gate** before committing:
   ```bash
   ./check
   ```
   This runs formatting checks, ESLint, unit tests with coverage, and a standalone build check.
   - To auto-format files: `npm run format`
   - To auto-fix lint issues: `npm run lint:fix`
6. **Commit, push, and open a Pull Request** back to `main`.

## Keeping `COGNOTIK.md` Player-Friendly

`COGNOTIK.md` is displayed to everyday players in the Cognotik Games arcade. If your change adds a new player-facing feature, please update `COGNOTIK.md` in warm, plain language without technical jargon or build instructions (developer documentation belongs in `README.md`).
