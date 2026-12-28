// Same Worker and Static Assets split as anomalyco/blood/site. The native
// Cloudflare plugin times out encoding the 92 MiB game, so delegate only the
// upload to Wrangler. It also parses _headers instead of exposing that file.
const command = thermite.plugin("thermite:command", {})
const production = thermite.stage === "production"
if (!production && thermite.stage !== "dev") throw new Error("Choose dev or production")

const worker = thermite.asset("./dist/worker")
const assets = thermite.asset("./dist/assets")
const config = thermite.asset("./wrangler.jsonc")
const run = ["../node_modules/.bin/wrangler", "deploy", "--config", "wrangler.jsonc"]
if (!production) run.push("--dry-run")

const release = command.Command("site", {
  run,
  inherit: ["HOME", "XDG_CONFIG_HOME", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"],
  env: { WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" },
  triggers: [worker.hash, assets.hash, config.hash],
})

export const workerName = "contact-front-solo"
export const result = release.exitCode
