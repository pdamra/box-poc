import { Handler } from 'aws-lambda';
import { Readable } from 'stream';
import { getSecret } from './get-secret';
import { createBoxClient } from './box-client-service';

/**
 * Publisher Lambda - Uploads JSON data to Box.com
 *
 * Accepts arbitrary JSON payload and stores it as a file in Box.
 * Files are named with pattern: poc-{id}-{timestamp}.json
 *
 * Example payload:
 * {
 *   "data": {
 *     "id": "order-123",
 *     "orderNumber": "ORD-123",
 *     "customer": "John Doe",
 *     "total": 299.99
 *   }
 * }
 */

interface PublisherEvent {
  data: {
    id: string; // Required: Unique identifier used in filename
    [key: string]: any; // Any additional fields to store
  };
}

interface PublisherResponse {
  statusCode: number;
  body: string;
}

export const handler: Handler<PublisherEvent, PublisherResponse> = async (event) => {
  console.log('Publisher invoked with payload:', JSON.stringify(event, null, 2));

  try {
    // Validate required field
    if (!event.data?.id) {
      throw new Error('Missing required field: data.id');
    }

    // Fetch Box credentials from Secrets Manager
    const secretName = process.env.SECRET_NAME || 'box-poc-credentials';
    const credentials = await getSecret(secretName);

    // Generate unique filename with timestamp
    const timestamp = Date.now();
    const filename = `poc-${event.data.id}-${timestamp}.json`;
    const folderId = credentials.BOX_FOLDER_ID || '0'; // Default to root folder

    console.log(`Uploading to Box: folder=${folderId}, file=${filename}`);

    // Initialize authenticated Box client
    const client = await createBoxClient(credentials);

    // Convert JSON to readable stream (Box SDK expects stream, not string)
    const fileContent = JSON.stringify(event.data, null, 2);
    const fileStream = new Readable({
      read() {
        this.push(fileContent);
        this.push(null); // EOF
      },
    });

    // Upload to Box
    const uploadedFile = await client.uploads.uploadFile({
      attributes: { name: filename, parent: { id: folderId } },
      file: fileStream,
    });

    const file = uploadedFile.entries![0];
    console.log(`Upload successful: fileId=${file.id}, fileName=${file.name}`);

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'File uploaded successfully',
        fileId: file.id,
        fileName: file.name,
      }),
    };
  } catch (error) {
    console.error('Upload failed:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        message: 'Failed to upload file',
        error: error instanceof Error ? error.message : String(error),
      }),
    };
  }
};
