# Contributing

1. Fork the repo and create a feature branch.
2. Install dependencies with `npm ci`.
3. Make your change. Browser code lives in `assets/js/NN-*.js`, one ES module per feature. Import what you use from the other files and export what they need.
4. Run `npm run format` and `npm run check` before opening a pull request.
5. Keep pull requests small and describe what changed and why.
