# Box.com Lambda Integration POC

AWS Lambda functions for Box.com API integration using box-node-sdk v10.

## Overview

Three Lambda functions demonstrate Box.com integration:

- **Publisher** - Uploads JSON data as files to Box
- **Retriever** - Downloads files from Box by ID
- **Webhook** - Receives Box webhook events via Function URL

## Quick Start

### 1. Create Box App

1. Go to [Box Developer Console](https://app.box.com/developers/console)
2. Create app with "Server Authentication (Client Credentials Grant)"
3. Note: Client ID, Client Secret, Enterprise ID

### 2. Setup AWS Credentials

Create secret in AWS Secrets Manager:

```bash
aws secretsmanager create-secret \
  --name box-poc-credentials \
  --secret-string '{
    "BOX_CLIENT_ID": "your_client_id",
    "BOX_CLIENT_SECRET": "your_client_secret",
    "BOX_ENTERPRISE_ID": "your_enterprise_id",
    "BOX_DEVELOPER_TOKEN": "optional_dev_token",
    "BOX_FOLDER_ID": "0"
  }'
```

### 3. Deploy

```bash
npm install
cd lambda-layer/nodejs && npm install && cd ../..
npx cdk bootstrap  # First time only
npx cdk deploy
```

## Usage

### Upload File to Box

```bash
aws lambda invoke \
  --function-name box-poc-publisher \
  --payload '{
    "data": {
      "id": "order-00001",
      "orderNumber": "ORD-00001",
      "customer": "John Doe",
      "total": 299.99,
      "items": [
        {"sku": "ABC123", "quantity": 2},
        {"sku": "XYZ789", "quantity": 1}
      ],
      "timestamp": "2025-11-24T10:30:00Z"
    }
  }' \
  --cli-binary-format raw-in-base64-out \
  /dev/stdout | jq
```

Creates file: `poc-test-00001-{timestamp}.json`

### Download File from Box

```bash
aws lambda invoke \
  --function-name box-poc-retriever \
  --payload '{"data":{"id":"2062492801303"}}' \
  --cli-binary-format raw-in-base64-out \
  /dev/stdout | jq
```

### Configure Webhook

1. Get Function URL from stack outputs
2. In Box Admin Console → Webhooks → Create New
3. Set Target URL to your Function URL
4. Select triggers (e.g., FILE.UPLOADED)

## Authentication Methods

Box supports multiple authentication methods. This POC uses **Client Credentials Grant (CCG)** with Developer Token fallback.

### Developer Token (Testing Only)

- ✅ No admin approval needed
- ✅ Works immediately
- ⚠️ Expires in 60 minutes
- ⚠️ Testing only - not for production

**Generate**: Box Console → Configuration → Generate Developer Token

Add to secret as `BOX_DEVELOPER_TOKEN`

### Client Credentials Grant - CCG (Production)

- ✅ Long-lived tokens with auto-refresh
- ✅ Server-to-server authentication
- ⚠️ Requires admin approval
- ✅ **Used by this POC**

**Setup**:

1. Create app with "Server Authentication (Client Credentials Grant)"
2. Box Console → Configuration → Enable scopes (Read/Write)
3. Authorization tab → Review and Submit
4. Admin approves in Admin Console → Apps → Custom Apps Manager

**Required Credentials**:

- `BOX_CLIENT_ID`
- `BOX_CLIENT_SECRET`
- `BOX_ENTERPRISE_ID` (for service account) or `BOX_USER_ID` (for user)

### JWT Authentication (Alternative)

- ✅ Long-lived tokens with auto-refresh
- ✅ Most secure (uses public/private key pairs)
- ⚠️ Requires admin approval
- ⚠️ More complex setup (key management)

**When to use**: High-security environments requiring key-based authentication

**Setup**:

1. Create app with "Server Authentication (with JWT)"
2. Generate key pair in Box Console (downloads JSON config)
3. Admin approves app
4. Store in secret: `BOX_CLIENT_ID`, `BOX_CLIENT_SECRET`, `BOX_JWT_KEY_ID`, `BOX_PRIVATE_KEY`, `BOX_PRIVATE_KEY_PASSPHRASE`, `BOX_ENTERPRISE_ID`

**Note**: This POC's `box-client-service.ts` supports JWT - just add the credentials to your secret.

### OAuth 2.0 (User Authentication)

- ✅ User authorizes app to access their Box account
- ✅ Standard OAuth flow with access/refresh tokens
- ⚠️ Requires user login and consent
- ❌ **Not suitable for server-to-server Lambda functions**

**When to use**: Web/mobile apps where users log in with their Box credentials

**Why not in this POC**: Lambda functions run autonomously without user interaction. OAuth requires user login flow (browser redirect), which doesn't fit the Lambda execution model.

### Authentication Priority in This POC

The `box-client-service.ts` checks credentials in this order:

1. **Developer Token** (if `BOX_DEVELOPER_TOKEN` exists)
2. **CCG with Enterprise ID** (if `BOX_ENTERPRISE_ID` + no JWT keys)
3. **CCG with User ID** (if `BOX_USER_ID` + no JWT keys)
4. **JWT with Enterprise ID** (if JWT keys + `BOX_ENTERPRISE_ID`)
5. **JWT with User ID** (if JWT keys + `BOX_USER_ID`)

## Architecture

### Publisher Lambda

- **Input**: `{ data: { id: string, ...fields } }`
- **Action**: Uploads JSON file to Box
- **Output**: `{ fileId, fileName }`

### Retriever Lambda

- **Input**: `{ data: { id: string } }` (Box file ID)
- **Action**: Downloads and parses JSON file
- **Output**: `{ data: {...} }`

### Webhook Lambda

- **Trigger**: HTTP POST from Box
- **Action**: Logs events to CloudWatch
- **Note**: Signature validation available (add keys to secret)

## Technical Architecture

### Lambda Layer for Box SDK

The Box Node SDK (~50MB with dependencies) is packaged as a Lambda Layer to:

- **Reduce deployment size**: Lambda code bundles are small, layer is reused
- **Faster deployments**: Layer changes infrequently, code deploys quickly
- **Shared dependencies**: All three functions use the same layer

**Layer structure**:

```
lambda-layer/
└── nodejs/           # Required path for Node.js layers
    ├── package.json  # Contains box-node-sdk dependency
    └── node_modules/ # Installed dependencies (created by npm install)
```

Lambda runtime automatically adds `/opt/nodejs/node_modules` to the module path, allowing functions to `import` from the layer.

**Build the layer**:

```bash
cd lambda-layer/nodejs
npm install  # Installs box-node-sdk and dependencies
```

### AWS Secrets Manager Lambda Extension

This POC uses the [AWS Parameters and Secrets Lambda Extension](https://docs.aws.amazon.com/secretsmanager/latest/userguide/retrieving-secrets_lambda.html) for optimal secret retrieval:

**How it works**:

1. Extension runs as a sidecar process in the Lambda execution environment
2. Caches secrets in-memory for the lifetime of the execution environment
3. Provides HTTP endpoint at `localhost:2773` for secret access
4. Automatically handles AWS authentication using Lambda's execution role

**Benefits**:

- **No AWS SDK required**: Simple HTTP call instead of `aws-sdk` import
- **Built-in caching**: Secrets cached across invocations (reduces latency + cost)
- **Automatic auth**: Uses Lambda's IAM role, no credential management
- **Lower cold start**: Extension loaded once per environment

**Implementation** (`get-secret.ts`):

```typescript
// Fetch from extension's local HTTP endpoint
const response = await fetch(
  `http://localhost:2773/secretsmanager/get?secretId=${secretName}`
);
```

**CDK Configuration** (`box-poc-stack.ts`):

```typescript
// Add extension layer
const secretsExtension = lambda.LayerVersion.fromLayerVersionArn(
  this,
  'SecretsExtension',
  `arn:aws:lambda:${this.region}:...` // Official AWS-provided layer
);

// Grant read permission
secret.grantRead(publisherFunction);
```

The extension automatically starts when the Lambda environment initializes and persists across warm invocations.

## File Structure

```
lambda/
├── publisher.ts          # Upload handler
├── retriever.ts          # Download handler
├── webhook.ts            # Webhook handler
├── box-client-service.ts # Shared Box client factory
└── get-secret.ts         # Secrets Manager extension HTTP client

lambda-layer/
└── nodejs/               # Lambda layer (added to /opt/nodejs)
    ├── package.json      # Box SDK dependency
    └── node_modules/     # Installed by npm (not in git)
```

## Troubleshooting

### 401 Unauthorized

- **Developer Token**: Expired (regenerate every 60 min)
- **CCG**: App not authorized by admin

### 403 Forbidden

- Missing scopes in Box app configuration
- Re-authorize app after scope changes

### Check Logs

```bash
aws logs tail /aws/lambda/box-poc-publisher --follow
```

## Security

- Credentials stored in AWS Secrets Manager (encrypted)
- Lambda functions use IAM roles with least-privilege access
- Webhook can validate Box signatures (optional)

## Clean Up

```bash
npx cdk destroy
aws secretsmanager delete-secret --secret-id box-poc-credentials
```

## CDK Commands

- `npm run build` - Compile TypeScript to JavaScript
- `npm run test` - Run Jest unit tests
- `npx cdk deploy` - Deploy to AWS
- `npx cdk diff` - Compare deployed vs current state
- `npx cdk synth` - Generate CloudFormation template

## Resources

- [Box Node SDK v10](https://github.com/box/box-node-sdk)
- [Box API Reference](https://developer.box.com/reference/)
- [Detailed Documentation](BOX_POC_README.md)
