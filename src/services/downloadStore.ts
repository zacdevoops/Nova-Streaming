import { File, Paths } from "expo-file-system";

const manifest = new File(Paths.document, "nova-downloads.json");

export async function readDownloadManifest<T>() {
  if (!manifest.exists) return [] as T[];
  try {
    const value = JSON.parse(await manifest.text()) as unknown;
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [] as T[];
  }
}

export async function writeDownloadManifest<T>(downloads: T[]) {
  await manifest.write(JSON.stringify(downloads));
}
