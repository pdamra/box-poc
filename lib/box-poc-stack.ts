import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as path from 'path';

export class BoxPocStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Create Secrets Manager secret for Box credentials
    // This will need to be populated manually with Box API credentials
    const boxSecret = secretsmanager.Secret.fromSecretNameV2(this, 'BoxSecret', 'box-poc-credentials');

    // Lambda layer for Box SDK dependencies
    const boxSdkLayer = new lambda.LayerVersion(this, 'BoxSdkLayer', {
      code: lambda.Code.fromAsset(path.join(__dirname, '../lambda-layer')),
      compatibleRuntimes: [lambda.Runtime.NODEJS_20_X],
      description: 'Box Node SDK and dependencies',
    });

    const secretsLayer = lambda.LayerVersion.fromLayerVersionArn(this, 'SecretsManagerExtension', 
      'arn:aws:lambda:us-east-1:177933569100:layer:AWS-Parameters-and-Secrets-Lambda-Extension:21');

    // Publisher Lambda Function
    const publisherFunction = new nodejs.NodejsFunction(this, 'PublisherFunction', {
      functionName: 'box-poc-publisher',
      runtime: lambda.Runtime.NODEJS_20_X,
      entry: path.join(__dirname, '../lambda/publisher.ts'),
      handler: 'handler',
      timeout: cdk.Duration.seconds(60),
      memorySize: 512,
      bundling: {
        externalModules: [],
        minify: true,
        forceDockerBundling: false,
      },
      layers: [boxSdkLayer, secretsLayer],
      environment: {
        SECRET_NAME: boxSecret.secretArn,
        PARAMETERS_SECRETS_EXTENSION_CACHE_ENABLED: 'true',
        SECRETS_MANAGER_TTL: '0', // No cache - fetch fresh every time (needed for short-lived Developer Tokens)
      },
    });

    // Grant read access to the secret
    boxSecret.grantRead(publisherFunction);

    // Retriever Lambda Function
    const retrieverFunction = new nodejs.NodejsFunction(this, 'RetrieverFunction', {
      functionName: 'box-poc-retriever',
      runtime: lambda.Runtime.NODEJS_20_X,
      entry: path.join(__dirname, '../lambda/retriever.ts'),
      handler: 'handler',
      timeout: cdk.Duration.seconds(60),
      memorySize: 512,
      bundling: {
        externalModules: [],
        minify: true,
        forceDockerBundling: false,
      },
      layers: [boxSdkLayer, secretsLayer],
      environment: {
        SECRET_NAME: boxSecret.secretArn,
        PARAMETERS_SECRETS_EXTENSION_CACHE_ENABLED: 'true',
        SECRETS_MANAGER_TTL: '0',
      },
    });

    // Grant read access to the secret
    boxSecret.grantRead(retrieverFunction);

    // Webhook Lambda Function with Function URL
    const webhookFunction = new nodejs.NodejsFunction(this, 'WebhookFunction', {
      functionName: 'box-poc-webhook',
      runtime: lambda.Runtime.NODEJS_20_X,
      entry: path.join(__dirname, '../lambda/webhook.ts'),
      handler: 'handler',
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
      bundling: {
        externalModules: [],
        minify: true,
        forceDockerBundling: false,
      },
    });

    // Add Function URL for webhook
    const webhookFunctionUrl = webhookFunction.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.NONE,
      cors: {
        allowedOrigins: ['*'],
        allowedMethods: [lambda.HttpMethod.POST],
        allowedHeaders: ['*'],
      },
    });

    // Outputs
    new cdk.CfnOutput(this, 'PublisherFunctionName', {
      value: publisherFunction.functionName,
      description: 'Publisher Lambda Function Name',
    });

    new cdk.CfnOutput(this, 'PublisherFunctionArn', {
      value: publisherFunction.functionArn,
      description: 'Publisher Lambda Function ARN',
    });

    new cdk.CfnOutput(this, 'RetrieverFunctionName', {
      value: retrieverFunction.functionName,
      description: 'Retriever Lambda Function Name',
    });

    new cdk.CfnOutput(this, 'RetrieverFunctionArn', {
      value: retrieverFunction.functionArn,
      description: 'Retriever Lambda Function ARN',
    });

    new cdk.CfnOutput(this, 'BoxCredentialsSecretArn', {
      value: boxSecret.secretArn,
      description: 'Box Credentials Secret ARN',
    });

    new cdk.CfnOutput(this, 'WebhookFunctionName', {
      value: webhookFunction.functionName,
      description: 'Webhook Lambda Function Name',
    });

    new cdk.CfnOutput(this, 'WebhookFunctionUrl', {
      value: webhookFunctionUrl.url,
      description: 'Webhook Function URL (use this as Box webhook endpoint)',
    });
  }
}
