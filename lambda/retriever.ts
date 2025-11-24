import { Handler } from 'aws-lambda';
import { getSecret } from './get-secret';
import { createBoxClient } from './box-client-service';

/**
 * Retriever Lambda - Downloads a file from Box.com by file ID
 *
 * Retrieves a file's content from Box and returns the parsed JSON data.
 *
 * Example payload:
 * {
 *   "data": {
 *     "id": "2062468064810"  // Box file ID
 *   }
 * }
 */

interface RetrieverEvent {
  data: {
    id: string; // Box file ID to download
  };
}

interface RetrieverResponse {
  statusCode: number;
  body: string;
}

export const handler: Handler<RetrieverEvent, RetrieverResponse> = async (event) => {
  console.log('Retriever invoked with payload:', JSON.stringify(event, null, 2));

  try {
    // Validate required field
    if (!event.data?.id) {
      throw new Error('Missing required field: data.id');
    }

    const fileId = event.data.id;

    // Fetch Box credentials from Secrets Manager
    const secretName = process.env.SECRET_NAME || 'box-poc-credentials';
    const credentials = await getSecret(secretName);

    // Initialize authenticated Box client
    const client = await createBoxClient(credentials);

    console.log(`Downloading file from Box: fileId=${fileId}`);

    // Download file content as stream
    const contentStream = await client.downloads.downloadFile(fileId);

    if (!contentStream) {
      throw new Error(`No content returned for file ${fileId}`);
    }

    // Convert stream to string
    const chunks: Buffer[] = [];
    for await (const chunk of contentStream) {
      chunks.push(Buffer.from(chunk));
    }
    const fileContent = Buffer.concat(chunks).toString('utf-8');

    // Parse JSON content
    const data = JSON.parse(fileContent);
    console.log(
      `Download successful: fileId=${fileId}, size=${fileContent.length} bytes`
    );

    return {
      statusCode: 200,
      body: JSON.stringify({ data }),
    };
  } catch (error) {
    console.error('Download failed:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        message: 'Failed to retrieve file',
        error: error instanceof Error ? error.message : String(error),
        data: null,
      }),
    };
  }
};
