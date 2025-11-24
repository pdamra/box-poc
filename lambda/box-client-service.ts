import { BoxClient } from 'box-node-sdk';
import {
  BoxJwtAuth,
  JwtConfig,
  BoxDeveloperTokenAuth,
  BoxCcgAuth,
  CcgConfig,
} from 'box-node-sdk/box';

/**
 * Box Credentials from AWS Secrets Manager
 */
export interface BoxCredentials {
  BOX_DEVELOPER_TOKEN?: string;
  BOX_CLIENT_ID?: string;
  BOX_CLIENT_SECRET?: string;
  BOX_JWT_KEY_ID?: string;
  BOX_PRIVATE_KEY?: string;
  BOX_PRIVATE_KEY_PASSPHRASE?: string;
  BOX_ENTERPRISE_ID?: string;
  BOX_USER_ID?: string;
  BOX_FOLDER_ID?: string;
}

/**
 * Creates and configures a Box client with appropriate authentication
 *
 * Authentication Priority:
 * 1. Developer Token (for quick testing, 60-minute expiry)
 * 2. Client Credentials Grant with Enterprise ID (CCG for Service Account)
 * 3. Client Credentials Grant with User ID (CCG for User Account)
 * 4. JWT with Enterprise ID (JWT for Service Account)
 * 5. JWT with User ID (JWT for User Account)
 *
 * @param credentials - Box credentials from AWS Secrets Manager
 * @returns Configured BoxClient instance
 */
export async function createBoxClient(credentials: BoxCredentials): Promise<BoxClient> {
  let client: BoxClient;

  // 1. Developer Token (highest priority for testing)
  if (credentials.BOX_DEVELOPER_TOKEN) {
    console.log('Authentication: Developer Token (60-min expiry, for quick testing)');
    const devAuth = new BoxDeveloperTokenAuth({
      token: credentials.BOX_DEVELOPER_TOKEN,
    });
    client = new BoxClient({ auth: devAuth });
  }
  // 2. Client Credentials Grant (CCG) with Enterprise ID
  else if (
    credentials.BOX_CLIENT_ID &&
    credentials.BOX_CLIENT_SECRET &&
    credentials.BOX_ENTERPRISE_ID &&
    !credentials.BOX_JWT_KEY_ID
  ) {
    console.log(
      'Authentication: Client Credentials Grant (CCG) with Enterprise/Service Account'
    );
    const ccgConfig = new CcgConfig({
      enterpriseId: credentials.BOX_ENTERPRISE_ID,
      clientId: credentials.BOX_CLIENT_ID,
      clientSecret: credentials.BOX_CLIENT_SECRET,
    });
    const ccgAuth = new BoxCcgAuth({ config: ccgConfig });
    client = new BoxClient({ auth: ccgAuth });

    const me = await client.users.getUserMe();
    console.log(`Authenticated as Service Account, user ID: ${me.id}`);
  }
  // 3. Client Credentials Grant (CCG) with User ID
  else if (
    credentials.BOX_CLIENT_ID &&
    credentials.BOX_CLIENT_SECRET &&
    credentials.BOX_USER_ID &&
    !credentials.BOX_JWT_KEY_ID
  ) {
    console.log('Authentication: Client Credentials Grant (CCG) with User Account');
    const ccgConfig = new CcgConfig({
      userId: credentials.BOX_USER_ID,
      clientId: credentials.BOX_CLIENT_ID,
      clientSecret: credentials.BOX_CLIENT_SECRET,
    });
    const ccgAuth = new BoxCcgAuth({ config: ccgConfig });
    client = new BoxClient({ auth: ccgAuth });

    const me = await client.users.getUserMe();
    console.log(`Authenticated as User Account, user ID: ${me.id}`);
  }
  // 4. JWT with Enterprise ID
  else if (
    credentials.BOX_CLIENT_ID &&
    credentials.BOX_CLIENT_SECRET &&
    credentials.BOX_JWT_KEY_ID &&
    credentials.BOX_PRIVATE_KEY &&
    credentials.BOX_PRIVATE_KEY_PASSPHRASE &&
    credentials.BOX_ENTERPRISE_ID
  ) {
    console.log('Authentication: JWT with Enterprise/Service Account');
    const jwtConfig = new JwtConfig({
      clientId: credentials.BOX_CLIENT_ID,
      clientSecret: credentials.BOX_CLIENT_SECRET,
      jwtKeyId: credentials.BOX_JWT_KEY_ID,
      privateKey: credentials.BOX_PRIVATE_KEY,
      privateKeyPassphrase: credentials.BOX_PRIVATE_KEY_PASSPHRASE,
      enterpriseId: credentials.BOX_ENTERPRISE_ID,
    });
    const jwtAuth = new BoxJwtAuth({ config: jwtConfig });
    client = new BoxClient({ auth: jwtAuth });

    const me = await client.users.getUserMe();
    console.log(`Authenticated as Service Account, user ID: ${me.id}`);
  }
  // 5. JWT with User ID
  else if (
    credentials.BOX_CLIENT_ID &&
    credentials.BOX_CLIENT_SECRET &&
    credentials.BOX_JWT_KEY_ID &&
    credentials.BOX_PRIVATE_KEY &&
    credentials.BOX_PRIVATE_KEY_PASSPHRASE &&
    credentials.BOX_USER_ID
  ) {
    console.log('Authentication: JWT with User Account');
    const jwtConfig = new JwtConfig({
      clientId: credentials.BOX_CLIENT_ID,
      clientSecret: credentials.BOX_CLIENT_SECRET,
      jwtKeyId: credentials.BOX_JWT_KEY_ID,
      privateKey: credentials.BOX_PRIVATE_KEY,
      privateKeyPassphrase: credentials.BOX_PRIVATE_KEY_PASSPHRASE,
      userId: credentials.BOX_USER_ID,
    });
    const jwtAuth = new BoxJwtAuth({ config: jwtConfig });
    client = new BoxClient({ auth: jwtAuth });

    const me = await client.users.getUserMe();
    console.log(`Authenticated as User Account, user ID: ${me.id}`);
  } else {
    throw new Error(
      'Invalid credentials: Must provide either Developer Token, CCG credentials (clientId + clientSecret + enterpriseId/userId), or JWT credentials (clientId + clientSecret + jwtKeyId + privateKey + passphrase + enterpriseId/userId)'
    );
  }

  return client;
}
