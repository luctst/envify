import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from 'fs';
import { join } from 'path';
import { encrypt, decrypt } from '../crypto';
import { parseEnvContent, linesToMap } from '../envfile';
import type { IRemote, RemoteFile, RemoteManifest, ManifestFileEntry } from './types';
import type { RemoteConfig } from '../config';

const MANIFEST_FILE = 'manifest.json';
const BLOBS_DIR = 'blobs';

export class FileRemote implements IRemote {
  private readonly root: string;
  private readonly blobsDir: string;

  constructor(config: RemoteConfig) {
    this.root = config.path;
    this.blobsDir = join(this.root, BLOBS_DIR);
  }

  push(
    files: RemoteFile[],
    key: Buffer,
    project: string,
    dryRun = false
  ): RemoteManifest {
    if (!dryRun) {
      mkdirSync(this.blobsDir, { recursive: true });
    }

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const manifest = this.loadManifest();
    manifest.project = project;
    manifest.updatedAt = Date.now();

    for (const { path: filePath, content } of files) {
      const ad = `${project}:${filePath}`;
      const payload = encrypt(Buffer.from(content, 'utf-8'), key, ad);
      const blobName = `${ts}.${filePath.replace(/\//g, '_')}.enc`;
      const blobPath = join(this.blobsDir, blobName);

      if (!dryRun) {
        writeFileSync(blobPath, JSON.stringify(payload), 'utf-8');
      }

      manifest.files[filePath] = {
        blob: join(BLOBS_DIR, blobName),
        algo: 'aes-256-gcm',
        updatedAt: Date.now(),
      };
    }

    if (!dryRun) {
      this.saveManifest(manifest);
    }

    return manifest;
  }

  pull(filePaths: string[], key: Buffer, project: string): RemoteFile[] {
    const manifest = this.loadManifest();

    if (!manifest.files || Object.keys(manifest.files).length === 0) {
      throw new Error('Remote is empty. Run envsync push first.');
    }

    return filePaths.map((filePath) => {
      const entry: ManifestFileEntry | undefined = manifest.files[filePath];
      if (!entry) {
        throw new Error(`No remote entry for file: ${filePath}`);
      }

      const blobPath = join(this.root, entry.blob);
      if (!existsSync(blobPath)) {
        throw new Error(`Blob not found: ${blobPath}`);
      }

      const payload = JSON.parse(readFileSync(blobPath, 'utf-8')) as Parameters<typeof decrypt>[0];
      const ad = `${project}:${filePath}`;
      const plaintext = decrypt(payload, key, ad);

      return { path: filePath, content: plaintext.toString('utf-8') };
    });
  }

  readMap(filePath: string, key: Buffer, project: string): Map<string, string> | null {
    try {
      const [result] = this.pull([filePath], key, project);
      return linesToMap(parseEnvContent(result?.content ?? ''));
    } catch {
      return null;
    }
  }

  private loadManifest(): RemoteManifest {
    const p = join(this.root, MANIFEST_FILE);
    if (!existsSync(p)) {
      return { version: 1, project: '', updatedAt: 0, files: {} };
    }
    return JSON.parse(readFileSync(p, 'utf-8')) as RemoteManifest;
  }

  private saveManifest(manifest: RemoteManifest): void {
    const p = join(this.root, MANIFEST_FILE);
    const tmp = `${p}.tmp`;
    writeFileSync(tmp, JSON.stringify(manifest, null, 2), 'utf-8');
    renameSync(tmp, p);
  }
}
