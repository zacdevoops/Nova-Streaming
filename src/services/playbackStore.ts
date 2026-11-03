import { File, Paths } from "expo-file-system";

export type PersistedAudioSession<T> = {
  track: T;
  positionMillis: number;
  durationMillis: number;
};

const manifest = new File(Paths.document, "nova-playback.json");

export async function readAudioSession<T>() {
  if (!manifest.exists) return null as PersistedAudioSession<T> | null;
  try {
    return JSON.parse(await manifest.text()) as PersistedAudioSession<T>;
  } catch {
    return null;
  }
}

export async function writeAudioSession<T>(session: PersistedAudioSession<T>) {
  await manifest.write(JSON.stringify(session));
}

export async function clearAudioSession() {
  if (manifest.exists) manifest.delete();
}
