import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateBucketCommand, CreateMultipartUploadCommand,
  DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, ListPartsCommand, PutBucketCorsCommand, S3Client, UploadPartCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, r2Enabled } from "./env";

/*
  Cloudflare R2 (S3-compatible) for episode recordings.
  Locally, RustFS from docker-compose stands in for R2 (same API).
  The keys stay on the server. Browsers upload each recording piece straight to storage with a
  short-lived signed link from our API (hosting platforms such as Vercel cap request bodies at
  4.5 MB, below R2's 5 MB minimum piece size, so pieces can't pass through our server).
  That needs a CORS rule on the bucket: see scripts/storage-cors.ts and the README.
*/
const g = globalThis as unknown as { __aphdsS3?: S3Client };

export function s3(): S3Client {
  if (!r2Enabled) throw new Error("Recording storage (R2) is not configured");
  g.__aphdsS3 ??= new S3Client({
    region: env.R2_REGION,
    endpoint: env.R2_ENDPOINT,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
    forcePathStyle: true,
    // Only add checksums where the storage API demands them. By default the SDK signs a checksum of an
    // empty body into upload links, and storage then rejects the browser's real bytes ("BadDigest").
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED"
  });
  return g.__aphdsS3;
}

const Bucket = () => env.R2_BUCKET;

/** Development helper: create the bucket if it doesn't exist (on R2 you create it in the dashboard) */
export async function ensureBucket() {
  try {
    await s3().send(new HeadBucketCommand({ Bucket: Bucket() }));
  } catch {
    await s3().send(new CreateBucketCommand({ Bucket: Bucket() }));
  }
}

export async function startUpload(key: string, contentType: string) {
  const res = await s3().send(new CreateMultipartUploadCommand({ Bucket: Bucket(), Key: key, ContentType: contentType }));
  if (!res.UploadId) throw new Error("Storage didn't return an upload id");
  return res.UploadId;
}

/** A link the recording host's browser can PUT one piece to, valid for a few minutes */
export function partUploadUrl(key: string, uploadId: string, partNumber: number, expiresIn = 600) {
  return getSignedUrl(s3(), new UploadPartCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId, PartNumber: partNumber }), { expiresIn });
}

/** The pieces storage actually has for an upload (the source of truth when joining them) */
export async function listUploadedParts(key: string, uploadId: string) {
  const parts: { PartNumber: number; ETag: string; size: number }[] = [];
  let marker: string | undefined;
  for (;;) {
    const res = await s3().send(new ListPartsCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId, PartNumberMarker: marker }));
    for (const p of res.Parts ?? []) {
      if (p.PartNumber && p.ETag) parts.push({ PartNumber: p.PartNumber, ETag: p.ETag, size: p.Size ?? 0 });
    }
    if (!res.IsTruncated || !res.NextPartNumberMarker) break;
    marker = String(res.NextPartNumberMarker);
  }
  return parts.sort((a, b) => a.PartNumber - b.PartNumber);
}

/** Let browsers on these sites upload pieces with signed links (needs a key allowed to change bucket settings) */
export async function setBucketCors(origins: string[]) {
  await s3().send(new PutBucketCorsCommand({
    Bucket: Bucket(),
    CORSConfiguration: {
      CORSRules: [{ AllowedOrigins: origins, AllowedMethods: ["PUT"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 }]
    }
  }));
}

export async function completeUpload(key: string, uploadId: string, parts: { PartNumber: number; ETag: string }[]) {
  await s3().send(new CompleteMultipartUploadCommand({
    Bucket: Bucket(), Key: key, UploadId: uploadId,
    MultipartUpload: { Parts: [...parts].sort((a, b) => a.PartNumber - b.PartNumber).map(({ PartNumber, ETag }) => ({ PartNumber, ETag })) }
  }));
}

export async function abortUpload(key: string, uploadId: string) {
  await s3().send(new AbortMultipartUploadCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId })).catch(() => {});
}

export async function deleteObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: Bucket(), Key: key }));
}

/** A short-lived link that downloads the file directly from storage */
export function downloadUrl(key: string, filename: string, expiresIn = 3600) {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: Bucket(), Key: key,
      ResponseContentDisposition: `attachment; filename="${filename.replace(/["\\\r\n]/g, "")}"`
    }),
    { expiresIn }
  );
}
