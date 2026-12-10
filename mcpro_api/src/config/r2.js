const { S3Client } = require('@aws-sdk/client-s3');

function createR2Client({ R2_ACCOUNT_ID, R2_JURISDICTION = 'default', R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY }, requestHandler) {
  const jurisdiction = R2_JURISDICTION !== 'default' ? '.' + R2_JURISDICTION : '';
  return new S3Client({
    endpoint: 'https://' + R2_ACCOUNT_ID + jurisdiction + '.r2.cloudflarestorage.com',
    region: 'auto',
    forcePathStyle: true,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    requestHandler: requestHandler ?? { connectionTimeout: 5000, requestTimeout: 30000 },
  });
}

module.exports = { createR2Client };
