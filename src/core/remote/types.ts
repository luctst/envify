import type { EnvMap } from '../envfile';

export interface RemoteFile {
  path: string;
  content: string;
}

export interface IRemote {
  push(files: RemoteFile[], key: Buffer, project: string, dryRun?: boolean): RemoteManifest;
  pull(filePaths: string[], key: Buffer, project: string): RemoteFile[];
  readMap(filePath: string, key: Buffer, project: string): EnvMap | null;
}

export interface ManifestFileEntry {
  blob: string;
  algo: string;
  updatedAt: number;
}

export interface RemoteManifest {
  version: number;
  project: string;
  updatedAt: number;
  files: Record<string, ManifestFileEntry>;
}
