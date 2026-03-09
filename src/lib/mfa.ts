import {
  generateSecret,
  generate,
  verify,
  generateURI,
} from "otplib";

const ISSUER = "Zero Bank";

export async function createMfaSecret(email: string) {
  const secret = generateSecret();
  const uri = generateURI({
    issuer: ISSUER,
    label: email,
    secret,
  });
  return { secret, uri };
}

export async function verifyMfaToken(secret: string, token: string): Promise<boolean> {
  try {
    const result = await verify({ secret, token });
    return Boolean(result);
  } catch {
    return false;
  }
}

export async function generateMfaToken(secret: string): Promise<string> {
  return await generate({ secret });
}
