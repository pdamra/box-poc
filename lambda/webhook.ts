import { Handler, APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

/**
 * Box Webhook Event Structure
 * Represents the payload sent by Box when a webhook is triggered
 * @see https://developer.box.com/guides/webhooks/handle/payload/
 */
interface BoxWebhookEvent {
  trigger: string; // Event that triggered the webhook (e.g., 'FILE.UPLOADED')
  webhook: {
    id: string;
    type: string;
  };
  source: {
    id: string; // ID of the file/folder that triggered the event
    type: string; // 'file' or 'folder'
    name?: string; // Name of the file/folder
    parent?: {
      id: string;
      name: string;
    };
  };
  created_by?: {
    id: string;
    type: string;
    name: string;
    login: string; // Email of the user who triggered the event
  };
  created_at?: string; // ISO 8601 timestamp
  additional_info?: any;
}

/**
 * Webhook Handler
 * Receives Box webhook events via Lambda Function URL
 * Logs event details to CloudWatch for monitoring and debugging
 */
export const handler: Handler<APIGatewayProxyEvent, APIGatewayProxyResult> = async (event) => {
  console.log('==== Box Webhook Received ====');
  console.log('Full Event:', JSON.stringify(event, null, 2));
  
  try {
    // Parse the webhook payload from Function URL request body
    const webhookPayload: BoxWebhookEvent = typeof event.body === 'string' 
      ? JSON.parse(event.body) 
      : event.body;
    
    // TODO: Add webhook signature validation for production
    // Requires BOX_WEBHOOK_PRIMARY_KEY and BOX_WEBHOOK_SECONDARY_KEY in secret
    // See: https://developer.box.com/guides/webhooks/handle/verify/
    
    console.log('Parsed Webhook Payload:', JSON.stringify(webhookPayload, null, 2));
    
    // Log structured webhook details for easy CloudWatch parsing
    console.log('Webhook Details:', {
      trigger: webhookPayload.trigger,
      sourceType: webhookPayload.source?.type,
      sourceId: webhookPayload.source?.id,
      sourceName: webhookPayload.source?.name,
      parentFolder: webhookPayload.source?.parent?.name,
      createdBy: webhookPayload.created_by?.name,
      createdByEmail: webhookPayload.created_by?.login,
      timestamp: webhookPayload.created_at,
    });
    
    // Return success response
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: 'Webhook received successfully',
        timestamp: new Date().toISOString(),
      }),
    };
  } catch (error) {
    console.error('Error processing webhook:', error);
    console.error('Error details:', error instanceof Error ? error.message : String(error));
    
    // Still return 200 to acknowledge receipt
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: 'Webhook received with errors',
        error: error instanceof Error ? error.message : String(error),
      }),
    };
  }
};
