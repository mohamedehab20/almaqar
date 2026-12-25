import { AppError } from "@/server/errors";

type StorageFailure = { message: string; status?: number; statusCode?: string; code?: string };
type Bucket = { download: (path: string) => PromiseLike<{ data: Blob | null; error: StorageFailure | null }> };

/** Storage answers a missing file with HTTP 400 or 404, and "404" or "NoSuchKey" in the body. A missing bucket is a setup error, not a missing file. */
function isMissingFile(e: StorageFailure) {
  if (e.code === "NoSuchBucket" || /bucket not found/i.test(e.message)) return false;
  return e.status === 404 || e.statusCode === "404" || e.statusCode === "NoSuchKey" || e.code === "NoSuchKey";
}

/**
 * A JSON file kept in Storage; null only when it does not exist yet. Any other failure throws: callers write the
 * file back, so taking a failed read for "nothing saved" would replace the company's data with an empty start.
 */
export async function readStoredJson<T>(bucket: Bucket, path: string): Promise<T | null> {
  const { data, error } = await bucket.download(path);
  if (error && isMissingFile(error)) return null;
  if (error || !data) throw new AppError("server_error", error?.message ?? `No data for ${path}`);
  try {
    return JSON.parse(await data.text()) as T;
  } catch {
    throw new AppError("server_error", `Unreadable JSON in ${path}`);
  }
}
