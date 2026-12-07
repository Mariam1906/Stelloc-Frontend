declare module "./scripts/validate-env.mjs" { export function validateEnv(env?: NodeJS.ProcessEnv): {stage:string;backend:string}; }
