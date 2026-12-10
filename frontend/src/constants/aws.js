// Resource identifiers for the Ayura Naturals portal. No secrets.
export const AWS_CONFIG = {
  region: "ap-south-1",
  userPoolId: "ap-south-1_TtoBfUP7p",
  userPoolClientId: "76elnsu48g3a8a42pk31dnau2e",
  apiBase: "https://cv0p11rpl1.execute-api.ap-south-1.amazonaws.com/Prod",
};

export function isAwsConfigured() {
  return Boolean(
    AWS_CONFIG.userPoolId &&
      AWS_CONFIG.userPoolClientId &&
      AWS_CONFIG.apiBase
  );
}
