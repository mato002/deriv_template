# Client branding and deployment

The platform has two independent brand profiles in this repository. They share the same application code, while each production build gets its own logo, SEO metadata, OAuth redirect, runtime defaults, and output directory.

| Client         | Domain               | Build command                  | Build output                         |
| -------------- | -------------------- | ------------------------------ | ------------------------------------ |
| Arrow Trader   | `updrivehub.com`     | `npm run build:arrow-trader`   | `packages/core/dist/arrow-trader/`   |
| Matech Traders | `matechtraders.site` | `npm run build:matech-traders` | `packages/core/dist/matech-traders/` |

Deploy each output directory to its matching domain's document root. Keep their server-side `api/data/settings.json` files separate; that folder stores deployment-specific settings. Both domains should serve HTTPS because Deriv OAuth requires secure redirect URIs.

The OAuth app used by each profile must have that domain's redirect URI registered in its Deriv app settings: `https://updrivehub.com/` or `https://matechtraders.site/`. The profiles currently use the existing OAuth app ID. Register both redirect URIs on that app, or set a distinct `auth.oauth_app_id` in the corresponding profile if Deriv provides separate apps.

To add a client, create `brands/<client>.json`, add that client's logo files under `assets/brand/`, then add a package script calling `scripts/build-brand.js` with the profile name. Do not create a long-lived Git branch per client; keep client-specific differences in profiles so shared fixes reach both deployments.
