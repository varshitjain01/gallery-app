require('dotenv').config();

const express = require('express');
const { S3Client, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const multer = require('multer');
const multerS3 = require('multer-s3');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.static('public'));

// ✅ Health check route (VERY IMPORTANT for AWS)
app.get('/', (req, res) => {
  res.send('App is running 🚀');
});

// ✅ Safe S3 setup (NO CRASH)
let upload;
let s3Client;

if (
  process.env.AWS_ACCESS_KEY_ID &&
  process.env.AWS_SECRET_ACCESS_KEY &&
  process.env.AWS_REGION &&
  process.env.S3_BUCKET
) {
  console.log("✅ S3 configured");

  s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    },
  });

  upload = multer({
    storage: multerS3({
      s3: s3Client,
      bucket: process.env.S3_BUCKET,
      metadata: (req, file, cb) =>
        cb(null, { fieldName: file.fieldname }),
      key: (req, file, cb) =>
        cb(null, Date.now() + '-' + file.originalname)
    })
  });

} else {
  console.log("⚠️ S3 NOT configured (running in safe mode)");
}

// ✅ Upload route (protected)
app.post('/upload', (req, res, next) => {
  if (!upload) {
    return res.status(500).json({ error: "S3 not configured" });
  }
  next();
}, upload.single('image'), (req, res) => {
  res.json({ message: 'Uploaded!', url: req.file.location });
});

// ✅ Fetch images
app.get('/images', async (req, res) => {
  if (!s3Client) {
    return res.status(500).json({ error: "S3 not configured" });
  }

  try {
    const command = new ListObjectsV2Command({
      Bucket: process.env.S3_BUCKET
    });

    const data = await s3Client.send(command);

    const images = data.Contents
      ? data.Contents.map(obj =>
          `https://${process.env.S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${obj.Key}`
        )
      : [];

    res.json(images);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ Start server
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});