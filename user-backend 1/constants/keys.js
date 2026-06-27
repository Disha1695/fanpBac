import "dotenv/config";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`❌ ${new Date().toLocaleString()} Missing required env var: ${name}`);
  return value;
}

export const keys = {
  FACTORY_CONTRACT: required("FACTORY_CONTRACT"),
  USER_CONTRACT: required("USER_CONTRACT"),
  RPC_URL: required("RPC_URL"),
  USDT_TOKEN: required("USDT_TOKEN"),
  JWT_SECRET: required("JWT_SECRET"),
  JWT_EXPIRE: required("JWT_EXPIRE"),
  PRIVY_APP_ID: required("PRIVY_APP_ID"),
  PRIVY_APP_SECRET: required("PRIVY_APP_SECRET"),
  PRIVY_VERIFICATION_KEY: required("PRIVY_VERIFICATION_KEY"),
  PRIVATE_KEY: required("PRIVATE_KEY"),
  PIMLICO_URL: required("PIMLICO_URL"),
  SECRET_KEY: required("SECRET_KEY"),
  API_PORT: required("API_PORT"),
  PICKX_CONTRACT: process.env.PICKX_CONTRACT || "",
};