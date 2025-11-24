import http from 'http'

export const getSecret = async (secretName: string): Promise<{
  BOX_CLIENT_ID: string;
  BOX_CLIENT_SECRET: string;
  BOX_ENTERPRISE_ID: string;
  BOX_JWT_KEY_ID: string;
  BOX_PRIVATE_KEY: string;
  BOX_PRIVATE_KEY_PASSPHRASE: string;
  BOX_DEVELOPER_TOKEN?: string;
  BOX_FOLDER_ID?: string;
  BOX_WEBHOOK_PRIMARY_KEY?: string;
  BOX_WEBHOOK_SECONDARY_KEY?: string;
}> => {
  const options = {
    hostname: 'localhost',
    port: 2773, // Default port for the extension
    path: `/secretsmanager/get?secretId=${secretName}`,
    method: 'GET',
    headers: {
      'X-Aws-Parameters-Secrets-Token': process.env.AWS_SESSION_TOKEN,
    }
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        const response = JSON.parse(data);
        const secretString = JSON.parse(response.SecretString);
        resolve(secretString);
      });
    });

    req.on('error', (error) => {
      reject(error);
    });
    req.end();
  });
}