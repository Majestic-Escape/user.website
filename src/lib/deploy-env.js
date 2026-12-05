// Which site this build is: live unless NEXT_PUBLIC_DEPLOY_ENV says otherwise (the dev and staging builds set
// "development" / "staging"; checked by scripts/check-deploy-env.mjs). Live-only tags check it: the Facebook
// pixel and the experiences form's post to the agency's lead webhook.
export const IS_PRODUCTION_SITE = (process.env.NEXT_PUBLIC_DEPLOY_ENV || "production") === "production";
