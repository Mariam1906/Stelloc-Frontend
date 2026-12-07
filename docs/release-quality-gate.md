# Frontend release-quality gate
A separate **Release gate / verify** GitHub Actions job runs typecheck, unit/privacy tests, ESLint, build, dependency scanning, Playwright route E2E, axe accessibility, deterministic mobile/desktop screenshot capture and local HTTP smoke. `release-evidence` artifacts are retained for 30 days, even on failures.

## Required maintainer actions
GitHub > Settings > Branches/Rulesets > main: require status check **Release gate / verify**, require up-to-date branches and reviewer approval, and restrict bypass. GitHub Actions cannot block merges until maintainers enforce branch protection. Configure Vercel production to deploy only approved main commits after required checks. This is a settings action, not something the pull request can change by itself.

## Evidence and boundaries
`release-evidence/manifest.json`, mobile and desktop screenshots and CI logs identify each run. Screenshot capture is deterministic and reviewable but **does not yet perform automated pixel-by-pixel baseline regression**; add approved baselines to complete strict automated visual regression. The browser E2E uses a local Next.js server with mocked Stellar integrations. The deployment smoke test verifies a built local Next.js server, not an external Vercel rollout. For a Vercel preview run `DEPLOYMENT_URL=https://your-project.vercel.app npm run test:deployment` with reviewed test target. Neither check validates real Stellar Testnet settlement or independent production security readiness.
